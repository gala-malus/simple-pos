import { useEffect, useMemo, useSyncExternalStore } from "react";
import Dexie, { liveQuery } from "dexie";

/**
 * Offline-first app SDK: Dexie (IndexedDB) backed collections with the
 * same surface the app expects (items / put / remove / move).
 *
 * Storage layout: a `records` table, rows keyed by [name, id] with an
 * integer `order` per collection (move() resequences it). Existing
 * localStorage data under `pos-collection:*` migrates into IndexedDB
 * automatically on first load; the old keys are left in place untouched.
 * Backup files keep the exact same JSON shape as the localStorage era.
 *
 * Journal (schema v2): every mutation also appends an immutable event to
 * the `events` table — the append-only source of truth. The `records`
 * table is a derived cache, rebuilt by folding the journal
 * (foldCollection). Events are additive facts keyed by
 * (lamport, deviceId, seq), so journals from multiple devices merge by
 * concatenation with no conflicts to resolve.
 */

const STORAGE_PREFIX = "pos-collection:";
const KNOWN_COLLECTIONS = new Set<string>([
  "categories",
  "products",
  "sales",
  "settings",
  "styling",
  "chartPrefs",
]);

interface RecordRow {
  name: string;
  id: string;
  order: number;
  value: unknown;
}

/** Append-only mutation event. `type` is `<collection>.<action>`. */
export interface JournalEvent {
  /** Globally unique: `${deviceId}:${seq}` */
  key: string;
  deviceId: string;
  /** Monotonic per device, 1-based; events are never deleted. */
  seq: number;
  /** Lamport clock: max(known lamport) + 1 at creation. */
  lamport: number;
  type: string;
  payload: unknown;
  /** ISO timestamp, display only — never used for ordering. */
  at: string;
}

export interface CollectionRecord<T = any> {
  id: string;
  value: T;
}

class PosDB extends Dexie {
  records!: Dexie.Table<RecordRow, [string, string]>;
  events!: Dexie.Table<JournalEvent, string>;
  constructor() {
    super("simple-pos");
    this.version(1).stores({
      records: "&[name+id], name, order",
    });
    this.version(2)
      .stores({
        records: "&[name+id], name, order",
        events: "&key, lamport, deviceId",
      })
      .upgrade(() => {
        /* v1 databases simply start with an empty journal; hydrate()
           seeds genesis events from the existing records. */
      });
  }
}

/** Direct database handle — used by the sync engine and tests. */
export const db = new PosDB();
const EMPTY: CollectionRecord[] = [];

// ---- device identity + clocks ----

const DEVICE_ID_KEY = "pos-device-id";

function readDeviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "anonymous";
  }
}

let currentDeviceId = readDeviceId();

/** Device identifier for this browser profile (stable across reloads). */
export function getDeviceId(): string {
  return currentDeviceId;
}

/**
 * Mint a fresh device identity: a new device id and an empty seq
 * counter. Used when the local journal is discarded (sync "replace"
 * flow) so newly minted event keys can never collide with this device's
 * old events that still live on the sync server.
 */
export function resetDeviceId(): void {
  try {
    window.localStorage.removeItem(DEVICE_ID_KEY);
  } catch {
    /* storage unavailable — the in-memory id still rotates */
  }
  currentDeviceId = readDeviceId();
}

// ---- in-memory cache (source of truth for React snapshots) ----

const hydrated = new Map<string, boolean>();
const cache = new Map<string, CollectionRecord[]>();
const snapshots = new Map<string, CollectionRecord[]>();
const listeners = new Map<
  string,
  { fns: Set<() => void>; live?: { unsubscribe: () => void } }
>();

function snapshotOf(name: string): CollectionRecord[] {
  if (!snapshots.has(name)) {
    snapshots.set(name, (cache.get(name) ?? []).slice());
  }
  return snapshots.get(name)!;
}

function notify(name: string) {
  snapshots.delete(name);
  const entry = listeners.get(name);
  if (entry) for (const fn of entry.fns) fn();
}

function setCache(name: string, records: CollectionRecord[]) {
  cache.set(name, records);
  notify(name);
}

function collectionOf(eventType: string): string {
  return eventType.slice(0, eventType.indexOf("."));
}

/** Deterministic fold order: (lamport, deviceId, seq). */
function compareEvents(a: JournalEvent, b: JournalEvent): number {
  return (
    a.lamport - b.lamport ||
    (a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : 0) ||
    a.seq - b.seq
  );
}

async function nextSeqForDevice(): Promise<number> {
  const count = await db.events
    .where("deviceId")
    .equals(currentDeviceId)
    .count();
  return count + 1;
}

async function nextLamport(): Promise<number> {
  const last = await db.events.orderBy("lamport").last();
  return (last?.lamport ?? 0) + 1;
}

/** Append one event. Call inside a transaction covering db.events. */
async function appendEventInTx(
  type: string,
  payload: unknown
): Promise<JournalEvent> {
  const seq = await nextSeqForDevice();
  const event: JournalEvent = {
    key: `${currentDeviceId}:${seq}`,
    deviceId: currentDeviceId,
    seq,
    lamport: await nextLamport(),
    type,
    payload,
    at: new Date().toISOString(),
  };
  await db.events.put(event);
  return event;
}

/** Append a journal event outside any open transaction. */
export async function appendEvent(
  type: string,
  payload: unknown
): Promise<JournalEvent> {
  return db.transaction("rw", db.events, () => appendEventInTx(type, payload));
}

/** Read the whole journal, in deterministic fold order. */
export async function listJournal(): Promise<JournalEvent[]> {
  const events = await db.events.toArray();
  return events.sort(compareEvents);
}

/**
 * Fold journal events of one collection into the `records` table.
 * Deterministic: events replay in (lamport, deviceId, seq) order, so
 * every device folds to identical state — last-write-wins for
 * menu/settings falls out of the total order, no wall clocks involved.
 * Sale events are pure appends. Removes are tombstones in the journal:
 * a later upsert of the same id legitimately re-creates the record.
 */
export async function foldCollection(name: string): Promise<void> {
  const events = (await listJournal()).filter(
    (event) => collectionOf(event.type) === name
  );
  const state = new Map<string, { value: unknown; order: number }>();
  for (const event of events) {
    const action = event.type.slice(name.length + 1);
    if (action === "upserted" || action === "created") {
      const payload = event.payload as {
        id: string;
        value: unknown;
        order?: number;
      };
      const existing = state.get(payload.id);
      state.set(payload.id, {
        value: payload.value,
        order: existing ? existing.order : (payload.order ?? state.size),
      });
    } else if (action === "removed") {
      const id = String((event.payload as { id?: unknown })?.id ?? "");
      state.delete(id);
    } else if (action === "reordered") {
      const ids = (event.payload as { ids?: string[] })?.ids ?? [];
      ids.forEach((id, index) => {
        const entry = state.get(id);
        if (entry) entry.order = index;
      });
    }
  }
  const rows: RecordRow[] = [...state.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([id, entry], index) => ({
      name,
      id,
      order: index,
      value: entry.value,
    }));
  await db.transaction("rw", db.records, async () => {
    await db.records.where("name").equals(name).delete();
    if (rows.length > 0) await db.records.bulkAdd(rows);
  });
  setCache(
    name,
    rows.map((row) => ({ id: row.id, value: row.value }))
  );
}

// One-time migration: seed an empty Dexie collection from localStorage.
async function migrateFromLocalStorage(name: string): Promise<void> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_PREFIX + name);
  } catch {
    return;
  }
  if (!raw) return;
  let records: CollectionRecord[] = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) records = parsed as CollectionRecord[];
  } catch {
    return;
  }
  const count = await db.records.where("name").equals(name).count();
  if (count > 0) return;
  const rows: RecordRow[] = records.map((record, index) => ({
    name,
    id: String(record?.id ?? ""),
    order: index,
    value: record?.value,
  }));
  if (rows.length > 0) await db.records.bulkAdd(rows);
}

/**
 * Genesis: if a collection has records but no journal events (pre-journal
 * database), synthesize one upsert event per record so the journal is the
 * authoritative history from that point on.
 */
async function seedGenesis(name: string): Promise<void> {
  const eventCount = await db.events
    .filter((event) => collectionOf(event.type) === name)
    .count();
  if (eventCount > 0) return;
  const rows = await db.records.where("name").equals(name).sortBy("order");
  if (rows.length === 0) return;
  await db.transaction("rw", db.events, async () => {
    for (const row of rows) {
      await appendEventInTx(`${name}.upserted`, {
        id: row.id,
        value: row.value,
        order: row.order,
      });
    }
  });
}

// Load a collection from IndexedDB into the cache exactly once.
async function hydrate(name: string): Promise<void> {
  if (hydrated.get(name)) return;
  hydrated.set(name, true); // set first so concurrent calls don't re-enter
  try {
    await migrateFromLocalStorage(name);
  } catch {
    /* migration is best-effort; the Dexie copy wins */
  }
  try {
    await seedGenesis(name);
    await foldCollection(name);
  } catch {
    /* fold is best-effort; fall back to the records table as-is */
    try {
      const rows = await db.records
        .where("name")
        .equals(name)
        .sortBy("order");
      if (!cache.has(name)) {
        cache.set(name, rows.map((row) => ({ id: row.id, value: row.value })));
      }
      notify(name);
    } catch {
      /* storage unavailable — keep whatever the cache holds */
    }
  }
}

function startLive(name: string) {
  // liveQuery keeps this tab in sync with writes from other tabs.
  return liveQuery(() => db.records.where("name").equals(name).toArray()).subscribe(
    {
      next: (rows) => {
        if (!hydrated.get(name) || !cache.has(name)) return;
        const sorted = (rows as RecordRow[])
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((row) => ({ id: row.id, value: row.value }));
        cache.set(name, sorted);
        notify(name);
      },
      error: () => {
        /* keep the cached copy on observation errors */
      },
    }
  );
}

function subscribe(name: string, fn: () => void): () => void {
  let entry = listeners.get(name);
  if (!entry) {
    entry = { fns: new Set() };
    listeners.set(name, entry);
  }
  entry.fns.add(fn);
  if (!hydrated.get(name)) void hydrate(name);
  if (!entry.live) entry.live = startLive(name);
  return () => {
    entry!.fns.delete(fn);
  };
}

async function nextOrder(name: string): Promise<number> {
  const rows = await db.records.where("name").equals(name).toArray();
  return rows.reduce((max, row) => Math.max(max, row.order + 1), 0);
}

function writeThrough(name: string, records: CollectionRecord[]) {
  cache.set(name, records);
  notify(name);
}

export function useCollection(name: string) {
  KNOWN_COLLECTIONS.add(name);
  const subscribeFn = useMemo(
    () => (onChange: () => void) => subscribe(name, onChange),
    [name]
  );
  const items = useSyncExternalStore(
    subscribeFn,
    () => snapshotOf(name),
    () => EMPTY
  );
  return useMemo(
    () => ({
      items,
      async put(id: string, value: unknown) {
        await db.transaction("rw", db.records, db.events, async () => {
          const existing = await db.records.get([name, id]);
          if (existing) {
            await db.records.put({ ...existing, value });
            await appendEventInTx(`${name}.upserted`, { id, value });
          } else {
            const order = await nextOrder(name);
            await db.records.add({ name, id, order, value });
            await appendEventInTx(`${name}.created`, { id, value, order });
          }
        });
        const records = cache.get(name) ?? [];
        const index = records.findIndex((record) => record.id === id);
        const updated = records.slice();
        if (index >= 0) updated[index] = { id, value };
        else updated.push({ id, value });
        writeThrough(name, updated);
      },
      async remove(id: string) {
        await db.transaction("rw", db.records, db.events, async () => {
          await db.records.delete([name, id]);
          await appendEventInTx(`${name}.removed`, { id });
        });
        const records = cache.get(name) ?? [];
        writeThrough(
          name,
          records.filter((record) => record.id !== id)
        );
      },
      async move(targetId: string, afterId: string | null) {
        const records = cache.get(name) ?? [];
        const from = records.findIndex((record) => record.id === targetId);
        if (from < 0) return;
        const reordered = records.slice();
        const [moved] = reordered.splice(from, 1);
        if (afterId == null) {
          reordered.unshift(moved);
        } else {
          const anchor = reordered.findIndex((record) => record.id === afterId);
          if (anchor < 0) reordered.push(moved);
          else reordered.splice(anchor + 1, 0, moved);
        }
        await db.transaction("rw", db.records, db.events, async () => {
          await db.records
            .where("name")
            .equals(name)
            .delete();
          await db.records.bulkAdd(
            reordered.map((record, index) => ({
              name,
              id: record.id,
              order: index,
              value: record.value,
            }))
          );
          await appendEventInTx(`${name}.reordered`, {
            ids: reordered.map((record) => record.id),
          });
        });
        writeThrough(name, reordered);
      },
    }),
    [name, items]
  );
}

export function useApp() {
  return useMemo(
    () => ({
      role: "editor",
      connection: "connected",
      user: { name: "Cashier" },
    }),
    []
  );
}

export function useSurfaceColor(color?: string) {
  useEffect(() => {
    if (typeof color === "string" && color.trim() !== "") {
      document.documentElement.style.setProperty("--pos-bg", color.trim());
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", color.trim());
    }
  }, [color]);
}

/* ================= Backup export / restore ================= */

export interface BackupFile {
  app: "simple-pos";
  version: 1;
  exportedAt: string;
  kind?: "backup" | "settings";
  collections: Record<string, CollectionRecord[]>;
}

export function registerCollection(name: string): void {
  KNOWN_COLLECTIONS.add(name);
}

export async function exportAllData(
  only?: readonly string[]
): Promise<BackupFile> {
  const names = new Set<string>([...KNOWN_COLLECTIONS]);
  try {
    const stored = await db.records.orderBy("name").keys();
    for (const key of stored) names.add(String(Array.isArray(key) ? key[0] : key));
  } catch {
    /* fall back to known collections only */
  }
  const collections: Record<string, CollectionRecord[]> = {};
  for (const name of names) {
    if (only && !only.includes(name)) continue;
    try {
      const rows = await db.records.where("name").equals(name).sortBy("order");
      collections[name] = rows.map((row) => ({ id: row.id, value: row.value }));
    } catch {
      collections[name] = [];
    }
  }
  return {
    app: "simple-pos",
    version: 1,
    exportedAt: new Date().toISOString(),
    collections,
  };
}

export interface ImportResult {
  imported: string[];
  skipped: string[];
}

export async function importAllData(data: BackupFile): Promise<ImportResult> {
  if (data?.app !== "simple-pos" || typeof data.collections !== "object") {
    throw new Error("Not a Simple POS backup file");
  }
  const imported: string[] = [];
  const skipped: string[] = [];
  for (const [name, records] of Object.entries(data.collections)) {
    if (!Array.isArray(records)) {
      skipped.push(name);
      continue;
    }
    // Restore as journal events, not a destructive overwrite: each record
    // in the file is removed-then-recreated as upsert events, so restoring
    // onto a device preserves the rest of that device's journal history.
    const existingIds = new Set(
      (await db.records.where("name").equals(name).toArray()).map(
        (row) => row.id
      )
    );
    await db.transaction("rw", db.events, async () => {
      for (const [index, record] of records.entries()) {
        const id = String(record?.id ?? "");
        if (existingIds.has(id)) {
          await appendEventInTx(`${name}.removed`, { id });
        }
        await appendEventInTx(`${name}.upserted`, {
          id,
          value: record?.value,
          order: existingIds.has(id) ? undefined : index,
        });
      }
    });
    if (!hydrated.get(name)) hydrated.set(name, true);
    await foldCollection(name);
    imported.push(name);
  }
  return { imported, skipped };
}
