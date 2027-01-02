import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deviceTagFromId,
  formatOrderNumber,
  buildSalesCsv,
  parseSalesCsv,
} from "../src/pos-core.js";

test("device tags are stable, 4 chars, and distinguish devices", () => {
  const a = deviceTagFromId("11111111-1111-1111-1111-111111111111");
  const b = deviceTagFromId("22222222-2222-2222-2222-222222222222");
  assert.equal(a.length, 4);
  assert.equal(b.length, 4);
  assert.notEqual(a, b);
  assert.equal(deviceTagFromId(a + "-suffix"), deviceTagFromId(a + "-suffix"));
  assert.match(a, /^[A-Z2-9]{4}$/); // ambiguity-free alphabet
  assert.equal(deviceTagFromId(""), "");
});

test("formatOrderNumber shows tag-number for tagged sales, plain for legacy", () => {
  assert.equal(
    formatOrderNumber({ orderNumber: 42, deviceTag: "KX7Q" }),
    "KX7Q-42"
  );
  assert.equal(formatOrderNumber({ orderNumber: 7 }), "7");
  assert.equal(formatOrderNumber({ id: "abc", orderNumber: 0 }), "0");
  assert.equal(formatOrderNumber({ id: "abc" }), "abc");
});

test("sales CSV round-trips the device column", () => {
  const csv = buildSalesCsv([
    {
      id: "s1",
      orderNumber: 1,
      deviceTag: "KX7Q",
      createdAt: "2027-01-02T10:00:00.000Z",
      cashier: "Cashier",
      itemCount: 2,
      itemsSummary: "Latte x2",
      items: [],
      total: 76,
    },
    {
      id: "s2",
      orderNumber: 2,
      createdAt: "2027-01-02T11:00:00.000Z",
      cashier: "Cashier",
      itemCount: 1,
      itemsSummary: "Tea",
      items: [],
      total: 30,
    },
  ]);
  assert.match(csv, /Device/);
  const parsed = parseSalesCsv(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.sales.length, 2);
  assert.equal(parsed.sales[0].deviceTag, "KX7Q");
  assert.equal(parsed.sales[0].orderNumber, 1);
  // Legacy row (no device column value) parses without a tag.
  assert.equal(parsed.sales[1].deviceTag, undefined);
  assert.equal(parsed.sales[1].orderNumber, 2);
});

test("tagged order cells in old exports parse into tag + number", () => {
  const csv = [
    "Order #,Date,Time,Cashier,Items,Item Count,Total",
    "KX7Q-42,2027-01-02,10:00,Cashier,Latte,1,38",
  ].join("\r\n");
  const parsed = parseSalesCsv(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.sales[0].deviceTag, "KX7Q");
  assert.equal(parsed.sales[0].orderNumber, 42);
});
