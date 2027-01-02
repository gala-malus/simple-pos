import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ALL_CATEGORIES,
  UNCATEGORIZED,
  addProductToOrderLines,
  buildExportFilename,
  buildMenuCsv,
  buildMenuExportFilename,
  buildOrderLines,
  buildSaleLineFields,
  buildSalesCsv,
  calculateItemCount,
  calculateOrderTotal,
  categoryExists,
  collectCategoryNames,
  escapeCsvCell,
  filterProductsByCategory,
  formatItemsSummary,
  getMoveAnchor,
  getNextOrderNumber,
  normalizeCategoryName,
  parseMenuCsv,
  parsePriceInput,
  parseSalesCsv,
  roundMoney,
  updateOrderLinesQuantity,
} from "../src/pos-core.js";

describe("POS core logic", () => {
  it("rounds money and parses valid prices", () => {
    assert.equal(roundMoney(0.1 + 0.2), 0.3);
    assert.equal(parsePriceInput("4.50"), 4.5);
    assert.equal(parsePriceInput("0"), 0);
    assert.equal(parsePriceInput("12.345"), 12.35);
    assert.equal(parsePriceInput("-1"), null);
    assert.equal(parsePriceInput(""), null);
    assert.equal(parsePriceInput("abc"), null);
  });

  it("computes order lines, totals, item counts and summary cleanly", () => {
    const products = [
      { id: "p1", name: "Espresso", price: 3.5 },
      { id: "p2", name: "Croissant", price: 4.25 },
      { id: "p3", name: "Tea", price: 2.75 },
    ];
    const lines = buildOrderLines(products, { p1: 2, p2: 1, removed: 4 });
    assert.equal(lines.length, 2);
    assert.equal(calculateItemCount(lines), 3);
    assert.equal(calculateOrderTotal(lines), 11.25);
    assert.equal(formatItemsSummary(lines), "2x Espresso, 1x Croissant");
  });

  it("computes reorder anchors for moving up and down", () => {
    const ids = ["a", "b", "c", "d"];
    assert.deepEqual(getMoveAnchor(ids, 0, "up"), { afterId: null, moved: false });
    assert.deepEqual(getMoveAnchor(ids, 1, "up"), { afterId: null, moved: true });
    assert.deepEqual(getMoveAnchor(ids, 2, "up"), { afterId: "a", moved: true });
    assert.deepEqual(getMoveAnchor(ids, 0, "down"), { afterId: "b", moved: true });
    assert.deepEqual(getMoveAnchor(ids, 2, "down"), { afterId: "d", moved: true });
    assert.deepEqual(getMoveAnchor(ids, 3, "down"), { afterId: null, moved: false });
  });

  it("increments order numbers from existing sales", () => {
    assert.equal(getNextOrderNumber([]), 1);
    assert.equal(getNextOrderNumber([{ orderNumber: 4 }, { orderNumber: 2 }]), 5);
  });

  it("escapes CSV cells per RFC 4180 and builds sales CSV", () => {
    assert.equal(escapeCsvCell("Plain"), "Plain");
    assert.equal(escapeCsvCell('Coffee, "Large"'), '"Coffee, ""Large"""');
    assert.equal(escapeCsvCell("Line1\nLine2"), '"Line1\nLine2"');

    const csv = buildSalesCsv([
      {
        cashier: 'James "JT" Tang',
        createdAt: "2026-12-19T08:30:00.000Z",
        itemCount: 3,
        itemsSummary: "2x Espresso, 1x Croissant",
        orderNumber: 1,
        total: 11.25,
      },
    ]);
    const lines = csv.split("\r\n");
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      "Order #,Date,Time,Cashier,Items,Item Count,Total,Device"
    );
    assert.ok(lines[1].includes('"James ""JT"" Tang"'));
    assert.ok(lines[1].includes('"2x Espresso, 1x Croissant"'));
    assert.ok(lines[1].endsWith(",3,11.25,"));
    assert.equal(
      buildExportFilename(new Date(2026, 11, 19)),
      "pos-sales-2026-12-19.csv"
    );
  });

  it("updates and adds lines when editing a past sale record", () => {
    const initial = [
      { name: "Espresso", price: 3.5, productId: "p1", qty: 2 },
    ];
    const increased = updateOrderLinesQuantity(initial, "p1", 3);
    assert.equal(increased[0].qty, 3);
    assert.equal(initial[0].qty, 2);

    const added = addProductToOrderLines(increased, {
      id: "p2",
      name: "Croissant",
      price: 4.25,
    });
    assert.equal(added.length, 2);
    assert.deepEqual(buildSaleLineFields(added), {
      itemCount: 4,
      itemsJson: JSON.stringify(added),
      itemsSummary: "3x Espresso, 1x Croissant",
      total: 14.75,
    });

    const incrementedExisting = addProductToOrderLines(added, {
      id: "p2",
      name: "Croissant",
      price: 4.25,
    });
    assert.equal(incrementedExisting[1].qty, 2);

    const removed = updateOrderLinesQuantity(incrementedExisting, "p1", 0);
    assert.equal(removed.length, 1);
    assert.equal(removed[0].productId, "p2");
  });

  it("normalizes, deduplicates, and filters items by category", () => {
    assert.equal(normalizeCategoryName("  Hot   Drinks "), "Hot Drinks");
    const categories = [
      { id: "c1", name: "Drinks" },
      { id: "c2", name: "Pastries" },
    ];
    assert.equal(categoryExists(categories, " drinks "), true);
    assert.equal(categoryExists(categories, "Merch"), false);

    const products = [
      { category: "Drinks", id: "p1", name: "Espresso", price: 3.5 },
      { category: "Pastries", id: "p2", name: "Croissant", price: 4.25 },
      { category: "", id: "p3", name: "Tote Bag", price: 12 },
    ];
    assert.deepEqual(collectCategoryNames(categories, products), [
      "Drinks",
      "Pastries",
    ]);
    assert.equal(
      filterProductsByCategory(products, ALL_CATEGORIES).length,
      3
    );
    assert.deepEqual(
      filterProductsByCategory(products, "Drinks").map((p) => p.id),
      ["p1"]
    );
    assert.deepEqual(
      filterProductsByCategory(products, UNCATEGORIZED).map((p) => p.id),
      ["p3"]
    );
  });

  it("exports and imports menu CSV cleanly including quotes, currency symbols, and errors", () => {
    const products = [
      { category: "Drinks", id: "p1", name: 'Espresso, "Double"', price: 4.5 },
      { category: "Pastries", id: "p2", name: "Croissant", price: 3.75 },
      { category: "", id: "p3", name: "Tote Bag", price: 12 },
    ];
    const csv = buildMenuCsv(products);
    assert.equal(
      buildMenuExportFilename(new Date(2026, 11, 19)),
      "pos-menu-2026-12-19.csv"
    );

    const roundTrip = parseMenuCsv(`\uFEFF${csv}`);
    assert.equal(roundTrip.errors.length, 0);
    assert.deepEqual(roundTrip.items, [
      {
        category: "Drinks",
        name: 'Espresso, "Double"',
        options: [],
        optionsEnabled: false,
        price: 4.5,
      },
      {
        category: "Pastries",
        name: "Croissant",
        options: [],
        optionsEnabled: false,
        price: 3.75,
      },
      {
        category: "",
        name: "Tote Bag",
        options: [],
        optionsEnabled: false,
        price: 12,
      },
    ]);

    const flexible = parseMenuCsv(
      [
        "Category,Item Name,Price ($)",
        "Drinks,Iced Tea,$5.50",
        "Snacks,Cookie,bad",
        ",Water,1.5",
        ", ,2.00",
      ].join("\n")
    );
    assert.deepEqual(flexible.items, [
      {
        category: "Drinks",
        name: "Iced Tea",
        options: [],
        optionsEnabled: false,
        price: 5.5,
      },
      {
        category: "",
        name: "Water",
        options: [],
        optionsEnabled: false,
        price: 1.5,
      },
    ]);
    assert.equal(flexible.errors.length, 2);
    assert.equal(flexible.errors[0].row, 3);
    assert.equal(flexible.errors[1].row, 5);

    const headerless = parseMenuCsv("Latte,4.00,Coffee\nMuffin,3.25");
    assert.equal(headerless.errors.length, 0);
    assert.deepEqual(headerless.items, [
      {
        category: "Coffee",
        name: "Latte",
        options: [],
        optionsEnabled: false,
        price: 4,
      },
      {
        category: "",
        name: "Muffin",
        options: [],
        optionsEnabled: false,
        price: 3.25,
      },
    ]);
  });

  it("round-trips exported sales CSV and parses flexible sales CSVs", () => {
    const products = [
      { category: "Drinks", id: "p1", name: "Espresso", price: 3.5 },
      { category: "Pastries", id: "p2", name: "Croissant", price: 4.25 },
    ];
    const exported = buildSalesCsv([
      {
        cashier: "James Tang",
        createdAt: "2026-12-19T08:30:00.000Z",
        itemCount: 3,
        itemsSummary: "2x Espresso, 1x Croissant",
        orderNumber: 7,
        total: 11.25,
      },
    ]);

    const parsed = parseSalesCsv(`\uFEFF${exported}`, products, "Fallback");
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.sales.length, 1);
    assert.equal(parsed.sales[0].orderNumber, 7);
    assert.equal(parsed.sales[0].cashier, "James Tang");
    assert.equal(parsed.sales[0].itemCount, 3);
    assert.equal(parsed.sales[0].total, 11.25);
    assert.equal(parsed.sales[0].items.length, 2);
    assert.equal(parsed.sales[0].items[0].productId, "p1");
    assert.equal(parsed.sales[0].items[0].qty, 2);

    const minimal = parseSalesCsv(
      [
        "Date,Items,Total",
        '2026-12-18,"1x Espresso, 1x Special Cake",$9.50',
        "2026-12-18,,5.00",
        "2026-12-18,1x Tea,not-a-number",
      ].join("\n"),
      products,
      "James"
    );
    assert.equal(minimal.sales.length, 1);
    assert.equal(minimal.sales[0].orderNumber, null);
    assert.equal(minimal.sales[0].cashier, "James");
    assert.equal(minimal.sales[0].itemCount, 2);
    assert.equal(minimal.sales[0].total, 9.5);
    // Special Cake gets remaining $6.00 (9.50 - 3.50) so edit total stays exact!
    assert.equal(minimal.sales[0].items[1].price, 6);
    assert.equal(minimal.errors.length, 2);
    assert.equal(minimal.errors[0].row, 3);
    assert.equal(minimal.errors[1].row, 4);
  });

});
