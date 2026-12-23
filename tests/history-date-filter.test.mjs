import assert from "node:assert/strict";

// Must run before any Date usage: HKT is UTC+8, so sales after 16:00 UTC on a
// date fall on the NEXT local day — the exact case that broke the table filter.
process.env.TZ = "Asia/Hong_Kong";

import test from "node:test";

import {
  ALL_SALE_DATES,
  collectSaleDates,
  filterSalesByDate,
} from "../src/history-chart-core.js";

const sale = (createdAt, n) => ({
  id: `s${n}`,
  orderNumber: n,
  createdAt,
  cashier: "Gala",
  itemCount: 1,
  total: 3.5,
  itemsSummary: "1x Espresso",
  items: [],
});

test("selecting today's date shows sales recorded near midnight local time", () => {
  // 2026-12-23 16:30 UTC = 2026-12-24 00:30 in Hong Kong (UTC+8).
  const lateEveningSale = sale("2026-12-23T16:30:00.000Z", 1);
  const daytimeSale = sale("2026-12-24T03:00:00.000Z", 2); // 11:00 HKT on the 24th
  const previousDaySale = sale("2026-12-22T04:00:00.000Z", 3); // 12:00 HKT on the 22nd
  const sales = [lateEveningSale, daytimeSale, previousDaySale];

  const dates = collectSaleDates(sales);
  assert.ok(dates.includes("2026-12-24"), `expected 2026-12-24 in ${dates}`);
  assert.ok(!dates.includes("2026-12-23"), `unexpected UTC day 2026-12-23 in ${dates}`);

  const today = filterSalesByDate(sales, "2026-12-24");
  assert.equal(today.length, 2);
  assert.deepEqual(
    today.map((s) => s.orderNumber).sort(),
    [1, 2]
  );
});

test("regression: filter never uses the raw UTC ISO prefix", () => {
  // Under the old buggy filter (createdAt.slice(0,10)), this sale was filed
  // under 2026-12-23 and invisible when selecting its local day 2026-12-24.
  const eveningSale = sale("2026-12-23T16:30:00.000Z", 1);
  assert.equal(filterSalesByDate([eveningSale], "2026-12-23").length, 0);
  assert.equal(filterSalesByDate([eveningSale], "2026-12-24").length, 1);
});

test("ALL_SALE_DATES returns every sale including unparseable dates", () => {
  const sales = [sale("2026-12-23T16:30:00.000Z", 1), sale("not-a-date", 2)];
  assert.equal(filterSalesByDate(sales, ALL_SALE_DATES).length, 2);
  assert.equal(filterSalesByDate(sales, "").length, 2);
  // Invalid dates never match a specific day instead of crashing
  assert.equal(filterSalesByDate([sale("not-a-date", 2)], "2026-12-24").length, 0);
});
