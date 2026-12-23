import { useEffect, useMemo, useSyncExternalStore } from "react";

/**
 * Minimal offline-first app SDK: localStorage-backed collections with the
 * same surface the app expects (items / put / remove / move).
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
const listeners = new Map();
const cache = new Map();

function loadCollection(name) {
  if (cache.has(name)) return cache.get(name);
  let records = [];
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + name);
    if (raw) records = JSON.parse(raw);
    if (!Array.isArray(records)) records = [];
  } catch {
    records = [];
  }
  cache.set(name, records);
  return records;
}

// Cached immutable snapshots — getSnapshot must return a stable value between
// mutations or React's useSyncExternalStore loops forever.
const snapshots = new Map();

function snapshotCollection(name) {
  if (!snapshots.has(name)) {
    snapshots.set(name, loadCollection(name).slice());
  }
  return snapshots.get(name);
}

function persistCollection(name) {
  const records = loadCollection(name);
  try {
    window.localStorage.setItem(STORAGE_PREFIX + name, JSON.stringify(records));
  } catch {
    /* storage full or unavailable — keep in-memory copy */
  }
  snapshots.delete(name); // invalidate so the next getSnapshot rebuilds once
}

function notify(name) {
  const set = listeners.get(name);
  if (set) for (const fn of set) fn();
}

function subscribe(name, fn) {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(fn);
  const onStorage = (event) => {
    if (event.key === STORAGE_PREFIX + name) {
      cache.delete(name);
      notify(name);
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.get(name).delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCollection(name) {
  KNOWN_COLLECTIONS.add(name);
  const subscribeFn = useMemo(
    () => (onChange) => subscribe(name, onChange),
    [name]
  );
  const items = useSyncExternalStore(
    subscribeFn,
    () => snapshotCollection(name),
    () => []
  );
  return useMemo(
    () => ({
      items,
      async put(id, value) {
        const records = loadCollection(name);
        const index = records.findIndex((record) => record.id === id);
        if (index >= 0) records[index] = { id, value };
        else records.push({ id, value });
        persistCollection(name);
        notify(name);
      },
      async remove(id) {
        const records = loadCollection(name);
        const index = records.findIndex((record) => record.id === id);
        if (index >= 0) records.splice(index, 1);
        persistCollection(name);
        notify(name);
      },
      async move(targetId, afterId) {
        const records = loadCollection(name);
        const from = records.findIndex((record) => record.id === targetId);
        if (from < 0) return;
        const [moved] = records.splice(from, 1);
        if (afterId == null) {
          records.unshift(moved);
        } else {
          const anchor = records.findIndex((record) => record.id === afterId);
          if (anchor < 0) records.push(moved);
          else records.splice(anchor + 1, 0, moved);
        }
        persistCollection(name);
        notify(name);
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

export function useSurfaceColor(color) {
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
  collections: Record<string, Array<{ id: string; value: unknown }>>;
}

export function registerCollection(name: string): void {
  KNOWN_COLLECTIONS.add(name);
}

export async function exportAllData(
  only?: readonly string[]
): Promise<BackupFile> {
  const names = new Set<string>([...KNOWN_COLLECTIONS]);
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith(STORAGE_PREFIX)) {
      names.add(key.slice(STORAGE_PREFIX.length));
    }
  }
  const collections: Record<string, Array<{ id: string; value: unknown }>> = {};
  for (const name of names) {
    if (only && !only.includes(name)) continue;
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX + name);
      const parsed = raw ? JSON.parse(raw) : [];
      collections[name] = Array.isArray(parsed) ? parsed : [];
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

export function importAllData(data: BackupFile): ImportResult {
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
    cache.set(name, JSON.parse(JSON.stringify(records)));
    persistCollection(name);
    snapshots.delete(name);
    notify(name);
    imported.push(name);
  }
  return { imported, skipped };
}
