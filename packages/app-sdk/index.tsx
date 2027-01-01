import { useEffect, useMemo, useSyncExternalStore } from "react";
import Dexie, { liveQuery } from "dexie";

/**
 * Offline-first app SDK: Dexie (IndexedDB) backed collections with the
 * same surface the app expects (items / put / remove / move).
 *
 * Storage layout: one `records` table, rows keyed by [name, id] with an
 * integer `order` per collection (move() resequences it). Existing
 * localStorage data under `pos-collection:*` migrates into IndexedDB
 * automatically on first load; the old keys are left in place untouched.
 * Backup files keep the exact same JSON shape as the localStorage era.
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

export interface CollectionRecord<T = any> {
  id: string;
  value: T;
}

class PosDB extends Dexie {
  records!: Dexie.Table<RecordRow, [string, string]>;
  constructor() {
    super("simple-pos");
    this.version(1).stores({
      records: "&[name+id], name, order",
    });
  }
}

const db = new PosDB();
const EMPTY: CollectionRecord[] = [];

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
        await db.transaction("rw", db.records, async () => {
          const existing = await db.records.get([name, id]);
          if (existing) {
            await db.records.put({ ...existing, value });
          } else {
            await db.records.add({
              name,
              id,
              order: await nextOrder(name),
              value,
            });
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
        await db.records.delete([name, id]);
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
        await db.transaction("rw", db.records, async () => {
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
    const rows: RecordRow[] = records.map((record, index) => ({
      name,
      id: String(record?.id ?? ""),
      order: index,
      value: record?.value,
    }));
    await db.transaction("rw", db.records, async () => {
      await db.records.where("name").equals(name).delete();
      if (rows.length > 0) await db.records.bulkAdd(rows);
    });
    hydrated.set(name, true);
    writeThrough(name, records.map((record) => ({ id: record.id, value: record.value })));
    imported.push(name);
  }
  return { imported, skipped };
}
