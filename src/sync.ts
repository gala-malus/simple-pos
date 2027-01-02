/**
 * Sync engine — mirrors the local journal to a self-hosted sync server
 * (Cloudflare Worker + Durable Object) and merges the server journal back
 * into this device.
 *
 * Direction of truth: the journal is the source of truth everywhere. The
 * server never folds state; it only concatenates events in arrival order
 * (a monotonic `cursor`). Merging = inserting the pulled events into the
 * local `events` table, then re-folding — exactly how two offline
 * journals already merge locally, so sync adds no new conflict logic.
 *
 * Idempotence on both ends:
 *  - push: keys the server already has are accepted as no-ops;
 *  - pull: events land in the `events` table keyed `deviceId:seq`, so a
 *    re-pulled event overwrites itself and fold stays deterministic.
 */

import { db, foldCollection, getDeviceId, resetDeviceId, type JournalEvent } from "@goodwork/app-sdk";

export interface SyncConfig {
  enabled: boolean;
  /** Sync server origin. Defaults to this site's own origin. */
  url: string;
  /** The shop's sync token (the access right — treat like a password). */
  token: string;
}

const CONFIG_KEY = "pos-sync-config";
const CURSOR_KEY = "pos-sync-cursor";
const ACKED_KEY = "pos-sync-acked";
const REALM = "shop";
const POLL_MS = 15_000;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — sync stays memory-only this session */
  }
}

export function defaultSyncUrl(): string {
  return window.location.origin;
}

export function loadSyncConfig(): SyncConfig {
  const stored = readJson<Partial<SyncConfig>>(CONFIG_KEY, {});
  return {
    enabled: stored.enabled === true,
    url: typeof stored.url === "string" && stored.url !== "" ? stored.url : defaultSyncUrl(),
    token: typeof stored.token === "string" ? stored.token : "",
  };
}

export function saveSyncConfig(config: SyncConfig): void {
  writeJson(CONFIG_KEY, config);
  resetRuntime();
  if (config.enabled) void kick();
}

export type SyncStatus = {
  lastSyncAt: string | null;
  lastError: string | null;
  live: boolean;
};

let status: SyncStatus = { lastSyncAt: null, lastError: null, live: false };
const statusListeners = new Set<() => void>();

function setStatus(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };
  for (const fn of statusListeners) fn();
}

export function subscribeSyncStatus(fn: () => void): () => void {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

export function getSyncStatus(): SyncStatus {
  return status;
}

// ---- runtime ----

let timer: number | null = null;
let socket: WebSocket | null = null;
let socketBackoff = 1_000;
let syncing = false;

function resetRuntime(): void {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  if (socket) {
    try {
      socket.close();
    } catch {
      /* already closed */
    }
  }
  socket = null;
  setStatus({ live: false });
}

/** Collections touched by a batch of events, for targeted re-folding. */
function collectionsOf(events: { type: string }[]): string[] {
  return [...new Set(events.map((event) => event.type.slice(0, event.type.indexOf("."))))];
}

async function pushOut(config: SyncConfig): Promise<void> {
  const acked = readJson<Record<string, number>>(ACKED_KEY, {});
  const deviceId = getDeviceId();
  const from = acked[deviceId] ?? 0;
  const pending = (
    await db.events
      .where("deviceId")
      .equals(deviceId)
      .and((event) => event.seq > from)
      .toArray()
  ).sort((a, b) => a.seq - b.seq);
  if (pending.length === 0) return;

  const response = await fetch(`${config.url}/api/sync/push?realm=${REALM}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}` },
    body: JSON.stringify({ events: pending }),
  });
  if (!response.ok) throw new Error(`push failed (${response.status})`);
  const result = (await response.json()) as { maxCursor?: number };
  if (result.maxCursor !== undefined) {
    advanceCursor(result.maxCursor);
  }
  acked[deviceId] = pending[pending.length - 1].seq;
  writeJson(ACKED_KEY, acked);
}

function advanceCursor(cursor: number): void {
  const current = readJson(CURSOR_KEY, 0);
  if (cursor > current) writeJson(CURSOR_KEY, cursor);
}

async function pullIn(config: SyncConfig): Promise<void> {
  // Loop until the server says the page is the last one.
  for (let pass = 0; pass < 100; pass += 1) {
    const since = readJson(CURSOR_KEY, 0);
    const response = await fetch(
      `${config.url}/api/sync/pull?realm=${REALM}&since=${since}`,
      { headers: { Authorization: `Bearer ${config.token}` } }
    );
    if (!response.ok) throw new Error(`pull failed (${response.status})`);
    const page = (await response.json()) as {
      events: JournalEvent[];
      maxCursor: number;
      done: boolean;
    };
    if (page.events.length === 0) return;

    await db.events.bulkPut(page.events);
    for (const name of collectionsOf(page.events)) {
      await foldCollection(name);
    }
    advanceCursor(page.maxCursor);
    if (page.done) return;
  }
}

async function syncOnce(): Promise<void> {
  const config = loadSyncConfig();
  if (!config.enabled || config.token === "" || syncing) return;
  syncing = true;
  try {
    await pushOut(config);
    await pullIn(config);
    setStatus({ lastSyncAt: new Date().toISOString(), lastError: null });
  } catch (error) {
    setStatus({
      lastError: error instanceof Error ? error.message : "sync failed",
    });
  } finally {
    syncing = false;
  }
}

function connectLive(config: SyncConfig): void {
  const wsUrl = `${config.url.replace(/^http/, "ws")}/api/sync/live?realm=${REALM}&token=${encodeURIComponent(config.token)}`;
  const ws = new WebSocket(wsUrl);
  socket = ws;
  ws.onopen = () => {
    socketBackoff = 1_000;
    setStatus({ live: true, lastError: null });
  };
  ws.onmessage = (message) => {
    if (message.data === "changed") void syncOnce();
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    setStatus({ live: false });
    // Reconnect with capped backoff; pulls also run on the poll timer,
    // so a dropped socket degrades to periodic sync, never to loss.
    window.setTimeout(() => {
      if (socket === null && loadSyncConfig().enabled) {
        connectLive(loadSyncConfig());
      }
    }, Math.min(socketBackoff, 30_000));
    socketBackoff *= 2;
  };
}

/**
 * Replace this device's local data with the server's version: drop the
 * local journal, adopt the server's journal, refold. Destructive to
 * local-only history — the UI makes the user download a backup first.
 */
export async function replaceLocalWithServer(): Promise<void> {
  const config = loadSyncConfig();
  if (!config.enabled || config.token === "") {
    throw new Error("Enable sync with a valid token first.");
  }
  await db.transaction("rw", db.events, db.records, async () => {
    await db.events.clear();
    await db.records.clear();
  });
  // Fresh identity: this device's old events still live on the server
  // (and will be pulled back), so new local events must not reuse the
  // old deviceId:seq key space.
  resetDeviceId();
  writeJson(ACKED_KEY, {});
  writeJson(CURSOR_KEY, 0);
  // Pull the server journal from the start; fold rebuilds every
  // collection, including the live cache.
  syncing = false;
  await syncOnce();
}

/** Run one sync round now (Settings "Sync now" button). */
export async function kick(): Promise<void> {
  await syncOnce();
}

/** Start the engine if sync is enabled. Safe to call repeatedly. */
export function startSync(): void {
  const config = loadSyncConfig();
  if (!config.enabled) return;
  if (timer === null) {
    timer = window.setInterval(() => void syncOnce(), POLL_MS);
    window.addEventListener("online", () => void syncOnce());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void syncOnce();
    });
  }
  if (socket === null) connectLive(config);
  void syncOnce();
}
