import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ALL_SALE_DATES,
  DEFAULT_CHART_SETTINGS,
  buildHourlyItemPerformance,
  buildNiceIntegerTicks,
  collectSaleDates,
  formatHourLabel,
  parseChartSettings,
  serializeChartSettings,
} from "../src/history-chart-core.js";

function makeLocalIso(year, month, day, hour, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0).toISOString();
}

describe("History hourly item performance chart", () => {
  it("buckets item quantities by hour of day and sorts series by total sold", () => {
    const sales = [
      {
        createdAt: makeLocalIso(2026, 12, 20, 11, 15),
        items: [
          { name: "Matcha Latte", qty: 2 },
          { name: "Scone", qty: 1 },
        ],
      },
      {
        createdAt: makeLocalIso(2026, 12, 20, 11, 45),
        items: [{ name: "Matcha Latte", qty: 1 }],
      },
      {
        createdAt: makeLocalIso(2026, 12, 20, 13, 10),
        items: [
          { name: "Hojicha", qty: 2 },
          { name: "Matcha Latte", qty: 3 },
        ],
      },
    ];

    const result = buildHourlyItemPerformance(sales);
    assert.deepEqual(result.hours, [11, 12, 13]);
    assert.equal(result.totalUnits, 9);
    assert.equal(result.maxCount, 3);
    assert.deepEqual(
      result.series.map((s) => ({
        counts: s.counts,
        name: s.name,
        totalQty: s.totalQty,
      })),
      [
        { counts: [3, 0, 3], name: "Matcha Latte", totalQty: 6 },
        { counts: [0, 0, 2], name: "Hojicha", totalQty: 2 },
        { counts: [1, 0, 0], name: "Scone", totalQty: 1 },
      ]
    );
  });

  it("pads single-hour sales to a 3-hour window and filters cleanly by local date", () => {
    const sales = [
      {
        createdAt: makeLocalIso(2026, 12, 20, 14, 5),
        items: [{ name: "Matcha Latte", qty: 4 }],
      },
      {
        createdAt: makeLocalIso(2026, 12, 21, 16, 20),
        items: [{ name: "Yuzu Soda", qty: 2 }],
      },
    ];

    assert.deepEqual(collectSaleDates(sales), ["2026-12-21", "2026-12-20"]);

    const day1 = buildHourlyItemPerformance(sales, "2026-12-20");
    assert.deepEqual(day1.hours, [13, 14, 15]);
    assert.equal(day1.series.length, 1);
    assert.deepEqual(day1.series[0].counts, [0, 4, 0]);

    const allDays = buildHourlyItemPerformance(sales, ALL_SALE_DATES);
    assert.deepEqual(allDays.hours, [14, 15, 16]);
    assert.equal(allDays.totalUnits, 6);
  });

  it("produces clean integer Y-axis ticks and hour labels", () => {
    assert.equal(formatHourLabel(9), "09:00");
    assert.equal(formatHourLabel(14), "14:00");
    assert.deepEqual(buildNiceIntegerTicks(3, 4), {
      maxTick: 3,
      ticks: [0, 1, 2, 3],
    });
    assert.deepEqual(buildNiceIntegerTicks(9, 4), {
      maxTick: 10,
      ticks: [0, 2, 4, 6, 8, 10],
    });
  });

  it("computes cumulative running counts across hours when cumulative is enabled", () => {
    const sales = [
      {
        createdAt: makeLocalIso(2026, 12, 20, 11, 15),
        items: [{ name: "Matcha Latte", qty: 2 }],
      },
      {
        createdAt: makeLocalIso(2026, 12, 20, 12, 10),
        items: [
          { name: "Matcha Latte", qty: 3 },
          { name: "Scone", qty: 1 },
        ],
      },
      {
        createdAt: makeLocalIso(2026, 12, 20, 14, 5),
        items: [{ name: "Matcha Latte", qty: 4 }],
      },
    ];

    const result = buildHourlyItemPerformance(sales, ALL_SALE_DATES, {
      cumulative: true,
    });
    assert.deepEqual(result.hours, [11, 12, 13, 14]);
    assert.equal(result.maxCount, 9);
    assert.deepEqual(result.series[0].counts, [2, 5, 5, 9]);
    assert.deepEqual(result.series[1].counts, [0, 1, 1, 1]);
  });

  it("round-trips persisted chart settings and recovers safely from invalid input", () => {
    const serialized = serializeChartSettings({
      chartKind: "stacked-bar",
      cumulative: true,
      dateFilter: "2026-12-20",
    });
    assert.deepEqual(parseChartSettings(serialized), {
      chartKind: "stacked-bar",
      cumulative: true,
      dateFilter: "2026-12-20",
    });
    assert.deepEqual(parseChartSettings("not-json"), DEFAULT_CHART_SETTINGS);
    assert.deepEqual(
      parseChartSettings(JSON.stringify({ chartKind: "unknown", cumulative: 1 })),
      {
        chartKind: "line",
        cumulative: true,
        dateFilter: ALL_SALE_DATES,
      }
    );
  });
});
