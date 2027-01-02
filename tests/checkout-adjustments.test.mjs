import { test } from "node:test";
import assert from "node:assert/strict";

import {
  applyOrderAdjustments,
  parseCouponAmountInput,
  parseDiscountPercentInput,
  roundMoney,
} from "../src/pos-core.js";
import { buildReceiptHtml } from "../src/receipt.js";

test("parseDiscountPercentInput validates 0–100 percentages", () => {
  assert.equal(parseDiscountPercentInput(""), null);
  assert.equal(parseDiscountPercentInput("abc"), null);
  assert.equal(parseDiscountPercentInput("-5"), null);
  assert.equal(parseDiscountPercentInput("101"), null);
  assert.equal(parseDiscountPercentInput("0"), 0);
  assert.equal(parseDiscountPercentInput("10"), 10);
  assert.equal(parseDiscountPercentInput("12.345"), 12.35);
  assert.equal(parseDiscountPercentInput("100"), 100);
});

test("parseCouponAmountInput validates fixed amounts", () => {
  assert.equal(parseCouponAmountInput(""), null);
  assert.equal(parseCouponAmountInput("-1"), null);
  assert.equal(parseCouponAmountInput("junk"), null);
  assert.equal(parseCouponAmountInput("5"), 5);
  assert.equal(parseCouponAmountInput("5.001"), 5);
  assert.equal(parseCouponAmountInput("0"), 0);
});

test("applyOrderAdjustments: percent first, then coupon, floored at zero", () => {
  assert.equal(applyOrderAdjustments(100), 100);
  assert.equal(applyOrderAdjustments(100, 10), 90);
  assert.equal(applyOrderAdjustments(100, 10, 5), 85);
  // Coupon larger than the discounted remainder clamps to zero.
  assert.equal(applyOrderAdjustments(100, 10, 500), 0);
  // Rounding: 10% of 33.33 → 29.9997 rounds to 30.
  assert.equal(applyOrderAdjustments(33.33, 10), 30);
  // 150% clamps to 100%, negative coupon clamps to 0.
  assert.equal(applyOrderAdjustments(100, 150, -20), 0);
});

const SALE = {
  id: "s1",
  orderNumber: 1,
  createdAt: "2026-12-19T08:30:00.000Z",
  cashier: "James",
  itemCount: 3,
  itemsSummary: "2x Espresso, 1x Croissant",
  items: [
    { productId: "p1", name: "Espresso", price: 3.5, qty: 2 },
    { productId: "p2", name: "Croissant", price: 4.25, qty: 1 },
  ],
};

test("receipt shows adjustment row and notes only when present", () => {
  const plain = buildReceiptHtml(SALE, { currency: "HKD" });
  assert.ok(!plain.includes("Discount/coupon"));
  assert.ok(!plain.includes("Notes:"));

  const discounted = buildReceiptHtml(
    {
      ...SALE,
      subtotal: 11.25,
      discountPercent: 10,
      couponAmount: 1.25,
      total: applyOrderAdjustments(11.25, 10, 1.25),
      notes: "No sugar",
    },
    { currency: "HKD" }
  );
  // Discount and coupon are separate receipt lines that reconcile with the
  // charged total: 11.25 − 10% (1.13) − coupon (1.24) = 8.88.
  assert.ok(discounted.includes("Discount (10%)"));
  assert.ok(discounted.includes("-1.13"));
  assert.ok(discounted.includes("Coupon"));
  assert.ok(discounted.includes("-1.24"));
  assert.ok(!discounted.includes("Discount/coupon"));
  assert.ok(discounted.includes("Notes: No sugar"));
  // Total line shows the adjusted total (11.25 → −10% → −1.25 coupon = 8.88).
  assert.ok(discounted.includes(">8.88</td>"));
});
