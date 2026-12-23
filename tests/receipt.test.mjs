import assert from "node:assert/strict";
import test from "node:test";

import { buildReceiptHtml, escapeReceiptText } from "../src/receipt.js";

const SALE = {
  id: "abc123",
  orderNumber: 128,
  cashier: "Gala",
  createdAt: "2026-12-23T10:30:00.000Z",
  total: 9.1,
  itemCount: 3,
  items: [
    { lineKey: "k1", name: "Espresso", price: 3.5, productId: "p1", qty: 1, optionDescription: "Double" },
    { lineKey: "k2", name: "Croissant", price: 2.8, productId: "p2", qty: 2 },
  ],
};

test("receipt renders shop, order meta, items, and total", () => {
  const html = buildReceiptHtml(SALE, { shopName: "Kowloon Café", currency: "HKD" });
  assert.match(html, /Kowloon Café/);
  assert.match(html, /Order 128/);
  assert.match(html, /Cashier: Gala/);
  assert.match(html, /1x<\/td><td>Espresso/);
  assert.match(html, /<div class="opt">Double<\/div>/);
  assert.match(html, /2xCroissant|2x<\/td><td>Croissant/);
  assert.match(html, /Total \(HKD\)/);
  assert.match(html, />9\.10</);
});

test("receipt escapes item names to prevent injection", () => {
  const hostile = {
    ...SALE,
    items: [{ lineKey: "k", name: '<script>alert("x")</script>', price: 1, productId: "p", qty: 1 }],
  };
  const html = buildReceiptHtml(hostile, { shopName: "<b>Shop</b>" });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;b&gt;Shop&lt;\/b&gt;/);
});

test("receipt handles missing data gracefully", () => {
  const html = buildReceiptHtml(
    { items: [], total: 0, id: "x" },
    { shopName: "" }
  );
  assert.match(html, /Simple POS/); // default shop name
  assert.match(html, />0\.00</);
  assert.doesNotMatch(html, /{{/); // no unfilled tokens
});

test("escapeReceiptText neutralizes markup", () => {
  const input = '<img src=x onerror="y">';
  assert.equal(escapeReceiptText(input), "&lt;img src=x onerror=&quot;y&quot;&gt;");
});
