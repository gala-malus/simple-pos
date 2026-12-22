import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addProductToOrderLines,
  buildMenuCsv,
  buildOrderLines,
  buildSalesCsv,
  calculateItemCount,
  calculateOrderTotal,
  formatItemsSummary,
  hasActiveOptions,
  makeOrderLineKey,
  normalizeOptionColor,
  normalizeProductOptions,
  parseMenuCsv,
  parseProductOptionsJson,
  parseSalesCsv,
  serializeProductOptions,
  updateOrderLinesQuantity,
} from "../src/pos-core.js";

describe("POS item single-selection options", () => {
  it("normalizes optional colors and option lists cleanly", () => {
    assert.equal(normalizeOptionColor("#ABC"), "#aabbcc");
    assert.equal(normalizeOptionColor(" #4A7C59 "), "#4a7c59");
    assert.equal(normalizeOptionColor(""), "");
    assert.equal(normalizeOptionColor("not-a-color"), "");

    const normalized = normalizeProductOptions([
      { color: "#4a7c59", description: "  Oat   milk ", id: "oat" },
      { color: "", description: "Whole milk", id: "whole" },
      { color: "#fff", description: "   ", id: "empty" },
    ]);
    assert.deepEqual(normalized, [
      { color: "#4a7c59", description: "Oat milk", id: "oat" },
      { color: "", description: "Whole milk", id: "whole" },
    ]);

    const serialized = serializeProductOptions(normalized);
    assert.deepEqual(parseProductOptionsJson(serialized), normalized);
  });

  it("tracks separate cart lines per option and round-trips CSV", () => {
    const matcha = {
      category: "Drinks",
      id: "p1",
      name: "Sample Matcha Latte",
      options: [
        { color: "#4a7c59", description: "Oat milk", id: "oat" },
        { color: "", description: "Whole milk", id: "whole" },
      ],
      optionsEnabled: true,
      price: 6.5,
    };
    assert.equal(hasActiveOptions(matcha), true);
    assert.equal(hasActiveOptions({ ...matcha, optionsEnabled: false }), false);

    const oatKey = makeOrderLineKey("p1", "oat");
    const wholeKey = makeOrderLineKey("p1", "whole");
    const lines = buildOrderLines([matcha], { [oatKey]: 1, [wholeKey]: 2 });
    assert.equal(lines.length, 2);
    assert.equal(calculateItemCount(lines), 3);
    assert.equal(calculateOrderTotal(lines), 19.5);
    assert.equal(
      formatItemsSummary(lines),
      "1x Sample Matcha Latte (Oat milk), 2x Sample Matcha Latte (Whole milk)"
    );

    const updated = updateOrderLinesQuantity(lines, oatKey, 3);
    assert.equal(updated[0].qty, 3);
    assert.equal(updated[1].qty, 2);

    const addedAnother = addProductToOrderLines(
      updated,
      matcha,
      matcha.options[1]
    );
    assert.equal(addedAnother.length, 2);
    assert.equal(addedAnother[1].qty, 3);

    const menuCsv = buildMenuCsv([matcha]);
    const parsedMenu = parseMenuCsv(menuCsv);
    assert.equal(parsedMenu.errors.length, 0);
    assert.equal(parsedMenu.items[0].optionsEnabled, true);
    assert.deepEqual(
      parsedMenu.items[0].options.map((o) => ({
        color: o.color,
        description: o.description,
      })),
      [
        { color: "#4a7c59", description: "Oat milk" },
        { color: "", description: "Whole milk" },
      ]
    );

    const salesCsv = buildSalesCsv([
      {
        cashier: "James",
        createdAt: "2026-12-19T09:00:00.000Z",
        itemCount: 3,
        itemsSummary:
          "1x Sample Matcha Latte (Oat milk), 2x Sample Matcha Latte (Whole milk)",
        orderNumber: 1,
        total: 19.5,
      },
    ]);
    const parsedSales = parseSalesCsv(salesCsv, [matcha], "James");
    assert.equal(parsedSales.errors.length, 0);
    assert.equal(parsedSales.sales[0].items.length, 2);
    assert.equal(parsedSales.sales[0].items[0].optionId, "oat");
    assert.equal(parsedSales.sales[0].items[0].optionColor, "#4a7c59");
    assert.equal(parsedSales.sales[0].items[1].optionId, "whole");
    assert.equal(parsedSales.sales[0].items[1].optionColor, undefined);
  });
});
