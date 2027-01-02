// Protocol tests for the sync server wire format. Pure functions — no
// Workers runtime — so plain node --test works.
import test from "node:test";
import assert from "node:assert/strict";

import { validateBatch, isValidEvent, pagePull, collectionOf } from "../sync-worker/src/protocol.ts";

function event(overrides = {}) {
  return {
    key: "device-a:1",
    deviceId: "device-a",
    seq: 1,
    lamport: 1,
    type: "sales.upserted",
    payload: { id: "s1" },
    at: new Date().toISOString(),
    ...overrides,
  };
}

test("valid event passes validation", () => {
  assert.equal(isValidEvent(event()), true);
});

test("key must equal deviceId:seq", () => {
  assert.equal(isValidEvent(event({ key: "device-b:9" })), false);
});

test("seq and lamport must be positive integers", () => {
  assert.equal(isValidEvent(event({ seq: 0 })), false);
  assert.equal(isValidEvent(event({ lamport: 1.5 })), false);
});

test("type must be <collection>.<known action>", () => {
  assert.equal(isValidEvent(event({ type: "sales.future_action" })), false);
  assert.equal(isValidEvent(event({ type: "sales" })), false);
  assert.equal(isValidEvent(event({ type: ".upserted" })), false);
});

test("payload must be an object", () => {
  assert.equal(isValidEvent(event({ payload: [1, 2] })), false);
  assert.equal(isValidEvent(event({ payload: null })), false);
});

test("deviceId length is capped", () => {
  assert.equal(isValidEvent(event({ deviceId: "x".repeat(129), key: `${"x".repeat(129)}:1` })), false);
});

test("validateBatch splits valid from rejected", () => {
  const batch = validateBatch([event(), { nope: true }, event({ seq: 2, key: "device-a:2" })]);
  assert.equal(batch.events.length, 2);
  assert.equal(batch.rejected, 1);
});

test("validateBatch rejects a non-array body", () => {
  const batch = validateBatch({ events: "nope" });
  assert.equal(batch.events.length, 0);
  assert.equal(batch.rejected, 0);
});

test("collectionOf extracts the collection name", () => {
  assert.equal(collectionOf("sales.upserted"), "sales");
});

test("pagePull pages without skipping events", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    event: event({ seq: index + 1, key: `device-a:${index + 1}` }),
    cursor: index + 1,
  }));
  const first = pagePull(rows, 0, 3);
  assert.equal(first.events.length, 3);
  assert.equal(first.maxCursor, 3);
  assert.equal(first.done, false);
  const last = pagePull(rows.slice(3), 3, 3);
  assert.equal(last.maxCursor, 6);
  assert.equal(last.done, false);
  const tail = pagePull(rows.slice(6), 6, 3);
  assert.equal(tail.maxCursor, 7);
  assert.equal(tail.done, true);
  const empty = pagePull(rows.slice(7), 7, 3);
  assert.equal(empty.maxCursor, 7);
  assert.equal(empty.done, true);
});
