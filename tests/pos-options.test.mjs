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
  getEffectiveUnitPrice,
  hasActiveOptions,
  makeOrderLineKey,
  normalizeOptionColor,
  normalizeOptionPriceAdd,
  normalizeProductOptions,
  parseMenuCsv,
  parseOptionPriceAddInput,
  parseProductOptionsJson,
  parseSalesCsv,
  serializeProductOptions,
  updateOrderLinesQuantity,
} from "../src/pos-core.js";

describe("POS item single-selection options", () => {
  it("normalizes optional colors, price add-ons, and option lists cleanly", () => {
    assert.equal(normalizeOptionColor("#ABC"), "#aabbcc");
    assert.equal(normalizeOptionColor(" #4A7C59 "), "#4a7c59");
    assert.equal(normalizeOptionColor(""), "");
    assert.equal(normalizeOptionColor("not-a-color"), "");

    assert.equal(normalizeOptionPriceAdd(undefined), 0);
    assert.equal(normalizeOptionPriceAdd(""), 0);
    assert.equal(normalizeOptionPriceAdd(-2), 0);
    assert.equal(normalizeOptionPriceAdd("1.5"), 1.5);
    assert.equal(normalizeOptionPriceAdd(0.755), 0.76);

    assert.equal(parseOptionPriceAddInput(""), 0);
    assert.equal(parseOptionPriceAddInput("  "), 0);
    assert.equal(parseOptionPriceAddInput("0"), 0);
    assert.equal(parseOptionPriceAddInput("2.25"), 2.25);
    assert.equal(parseOptionPriceAddInput("-1"), null);
    assert.equal(parseOptionPriceAddInput("abc"), null);

    assert.equal(getEffectiveUnitPrice(6.5, { priceAdd: 1.5 }), 8);
    assert.equal(getEffectiveUnitPrice(6.5, { priceAdd: 0 }), 6.5);
    assert.equal(getEffectiveUnitPrice(6.5, null), 6.5);

    const normalized = normalizeProductOptions([
      { color: "#4a7c59", description: "  Oat   milk ", id: "oat", priceAdd: 1.25 },
      { color: "", description: "Whole milk", id: "whole" },
      { color: "#fff", description: "   ", id: "empty", priceAdd: 5 },
    ]);
    assert.deepEqual(normalized, [
      { color: "#4a7c59", description: "Oat milk", id: "oat", priceAdd: 1.25 },
      { color: "", description: "Whole milk", id: "whole", priceAdd: 0 },
    ]);

    const serialized = serializeProductOptions(normalized);
    assert.deepEqual(parseProductOptionsJson(serialized), normalized);
  });

  it("tracks separate cart lines with option price add-ons and round-trips CSV", () => {
    const matcha = {
      category: "Drinks",
      id: "p1",
      name: "Sample Matcha Latte",
      options: [
        { color: "#4a7c59", description: "Oat milk", id: "oat", priceAdd: 1.5 },
        { color: "", description: "Whole milk", id: "whole", priceAdd: 0 },
        { color: "", description: "Large", id: "large", priceAdd: 2 },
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
    assert.equal(lines[0].price, 8);
    assert.equal(lines[1].price, 6.5);
    assert.equal(calculateItemCount(lines), 3);
    assert.equal(calculateOrderTotal(lines), 21);
    assert.equal(
      formatItemsSummary(lines),
      "1x Sample Matcha Latte (Oat milk), 2x Sample Matcha Latte (Whole milk)"
    );

    const updated = updateOrderLinesQuantity(lines, oatKey, 3);
    assert.equal(updated[0].qty, 3);
    assert.equal(updated[1].qty, 2);

    const addedLarge = addProductToOrderLines(
      updated,
      matcha,
      matcha.options[2]
    );
    assert.equal(addedLarge.length, 3);
    assert.equal(addedLarge[2].price, 8.5);
    assert.equal(addedLarge[2].qty, 1);

    const menuCsv = buildMenuCsv([matcha]);
    const parsedMenu = parseMenuCsv(menuCsv);
    assert.equal(parsedMenu.errors.length, 0);
    assert.equal(parsedMenu.items[0].optionsEnabled, true);
    assert.deepEqual(
      parsedMenu.items[0].options.map((o) => ({
        color: o.color,
        description: o.description,
        priceAdd: o.priceAdd,
      })),
      [
        { color: "#4a7c59", description: "Oat milk", priceAdd: 1.5 },
        { color: "", description: "Whole milk", priceAdd: 0 },
        { color: "", description: "Large", priceAdd: 2 },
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
        total: 21,
      },
    ]);
    const parsedSales = parseSalesCsv(salesCsv, [matcha], "James");
    assert.equal(parsedSales.errors.length, 0);
    assert.equal(parsedSales.sales[0].items.length, 2);
    assert.equal(parsedSales.sales[0].items[0].optionId, "oat");
    assert.equal(parsedSales.sales[0].items[0].optionColor, "#4a7c59");
    assert.equal(parsedSales.sales[0].items[0].price, 8);
    assert.equal(parsedSales.sales[0].items[1].optionId, "whole");
    assert.equal(parsedSales.sales[0].items[1].optionColor, undefined);
    assert.equal(parsedSales.sales[0].items[1].price, 6.5);
  });
});
