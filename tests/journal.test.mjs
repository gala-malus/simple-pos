import { test } from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createJiti } from "jiti";

// Minimal browser globals the SDK expects before it is imported.
globalThis.window = {
  localStorage: {
    _s: new Map(),
    getItem(k) {
      return this._s.has(k) ? this._s.get(k) : null;
    },
    setItem(k, v) {
      this._s.set(k, String(v));
    },
  },
};

const jiti = createJiti(import.meta.url);
const sdk = await jiti.import("../packages/app-sdk/index.tsx");
const { appendEvent, listJournal, foldCollection, getDeviceId, importAllData, exportAllData } =
  sdk;

test("appendEvent produces deterministic keys and clocks", async () => {
  const first = await appendEvent("products.upserted", {
    id: "p1",
    value: { id: "p1", name: "Latte", price: 38 },
    order: 0,
  });
  const second = await appendEvent("products.upserted", {
    id: "p1",
    value: { id: "p1", name: "Latte", price: 40 },
  });
  assert.equal(getDeviceId().length > 0, true);
  assert.equal(first.deviceId, getDeviceId());
  assert.equal(second.seq, first.seq + 1);
  assert.equal(second.lamport, first.lamport + 1);
  const journal = await listJournal();
  assert.ok(journal.length >= 2);
});

test("fold replays upserts, edits and removes deterministically", async () => {
  await appendEvent("categories.upserted", {
    id: "c1",
    value: { id: "c1", name: "Coffee" },
    order: 0,
  });
  await appendEvent("categories.upserted", {
    id: "c2",
    value: { id: "c2", name: "Tea" },
    order: 1,
  });
  await appendEvent("categories.removed", { id: "c2" });
  // Sale: pure append, id preserved.
  await appendEvent("sales.created", {
    id: "s1",
    value: { id: "s1", total: 76 },
    order: 0,
  });
  await foldCollection("categories");
  await foldCollection("sales");
  const backup = await exportAllData();
  assert.deepEqual(
    backup.collections.categories.map((r) => r.id),
    ["c1"]
  );
  assert.deepEqual(
    backup.collections.sales.map((r) => r.id),
    ["s1"]
  );
});

test("backup restore lands as journal events, not destructive overwrite", async () => {
  // Device already has a record not present in the backup file.
  await appendEvent("styling.upserted", {
    id: "mine",
    value: { id: "mine", tint: "#ff0000" },
    order: 0,
  });
  await foldCollection("styling");
  const result = await importAllData({
    app: "simple-pos",
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: {
      styling: [{ id: "mine", value: { id: "mine", tint: "#00ff00" } }],
    },
  });
  assert.deepEqual(result.imported, ["styling"]);
  const backup = await exportAllData(["styling"]);
  const rows = backup.collections.styling;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].value.tint, "#00ff00"); // restore wins
  // And the journal records both: original genesis + removed + upsert.
  const journal = await listJournal();
  const stylingEvents = journal.filter((e) => e.type.startsWith("styling."));
  const types = stylingEvents.map((e) => e.type);
  assert.ok(types.includes("styling.removed"));
  assert.ok(types.includes("styling.upserted"));
});

test("two devices' journals merge by concatenation with a deterministic winner", async () => {
  // Simulate device B's journal by hand-writing events with its own
  // identity — exactly what a future sync merge would import.
  const B = { deviceId: "device-b", seq: 1, key: "device-b:1", at: new Date().toISOString() };
  const { db } = await jiti.import("../packages/app-sdk/index.tsx").then((m) => ({ db: m.__dbForTests }));
  assert.ok(db, "test hook exposed");
  await db.events.put({
    ...B,
    lamport: 1,
    type: "settings.upserted",
    payload: { id: "main", value: { id: "main", tip: true } },
  });
  // This device writes the same setting at a higher lamport.
  await appendEvent("settings.upserted", {
    id: "main",
    value: { id: "main", tip: false },
  });
  await foldCollection("settings");
  const backup = await exportAllData(["settings"]);
  const row = backup.collections.settings.find((r) => r.id === "main");
  // Higher lamport wins — deterministic on every device.
  assert.equal(row.value.tip, false);
});
