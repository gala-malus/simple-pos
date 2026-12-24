export const ALL_SALE_DATES = "__all_dates__";

export const DEFAULT_CHART_SETTINGS = Object.freeze({
  chartKind: "line",
  cumulative: false,
  dateFilter: ALL_SALE_DATES,
});

const VALID_CHART_KINDS = new Set(["line", "bar", "stacked-bar"]);

export function parseChartSettings(raw) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ...DEFAULT_CHART_SETTINGS };
  }
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULT_CHART_SETTINGS };
    }
    const chartKind = VALID_CHART_KINDS.has(parsed.chartKind)
      ? parsed.chartKind
      : DEFAULT_CHART_SETTINGS.chartKind;
    const cumulative = Boolean(parsed.cumulative);
    const dateFilter =
      typeof parsed.dateFilter === "string" && parsed.dateFilter.trim() !== ""
        ? parsed.dateFilter.trim()
        : ALL_SALE_DATES;
    return { chartKind, cumulative, dateFilter };
  } catch {
    return { ...DEFAULT_CHART_SETTINGS };
  }
}

export function serializeChartSettings(settings) {
  const chartKind = VALID_CHART_KINDS.has(settings?.chartKind)
    ? settings.chartKind
    : DEFAULT_CHART_SETTINGS.chartKind;
  const cumulative = Boolean(settings?.cumulative);
  const dateFilter =
    typeof settings?.dateFilter === "string" &&
    settings.dateFilter.trim() !== ""
      ? settings.dateFilter.trim()
      : ALL_SALE_DATES;
  return JSON.stringify({ chartKind, cumulative, dateFilter });
}

export const CHART_SERIES_COLORS = [
  "#f94144",
  "#277da1",
  "#43aa8b",
  "#b45309",
  "#7e22ce",
  "#be185d",
  "#0f766e",
  "#4f46e5",
  "#ea580c",
  "#334155",
];

export function localDateKey(date) {
  return toLocalDateKey(date);
}

function toLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(year)}-${month}-${day}`;
}

export function formatHourLabel(hour) {
  const clamped = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
  return `${String(clamped).padStart(2, "0")}:00`;
}

export function formatHourRangeLabel(hour) {
  const clamped = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
  const hh = String(clamped).padStart(2, "0");
  return `${hh}:00–${hh}:59`;
}

export function collectSaleDates(sales) {
  const dates = new Set();
  for (const sale of sales ?? []) {
    const parsed = new Date(sale?.createdAt ?? "");
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }
    dates.add(toLocalDateKey(parsed));
  }
  return [...dates].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export function buildNiceIntegerTicks(maxValue, targetCount = 4) {
  const safeMax = Math.max(1, Math.ceil(Number(maxValue) || 0));
  if (safeMax <= targetCount) {
    const ticks = [];
    for (let v = 0; v <= safeMax; v += 1) {
      ticks.push(v);
    }
    return { maxTick: safeMax, ticks };
  }

  const rawStep = safeMax / targetCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  let niceFactor = 1;
  if (normalized <= 1) {
    niceFactor = 1;
  } else if (normalized <= 2.5) {
    niceFactor = 2;
  } else if (normalized <= 5) {
    niceFactor = 5;
  } else {
    niceFactor = 10;
  }
  const step = Math.max(1, Math.ceil(niceFactor * magnitude));
  const maxTick = Math.ceil(safeMax / step) * step;
  const ticks = [];
  for (let v = 0; v <= maxTick; v += step) {
    ticks.push(v);
  }
  return { maxTick, ticks };
}

export function toCumulativeCounts(counts) {
  let running = 0;
  return (counts ?? []).map((value) => {
    running += Number(value) || 0;
    return running;
  });
}

export function buildHourlyItemPerformance(
  sales,
  dateFilter = ALL_SALE_DATES,
  options = {}
) {
  const cumulative = Boolean(options?.cumulative);
  const itemBuckets = new Map();
  let minHour = 23;
  let maxHour = 0;
  let matchedSales = 0;
  let totalUnits = 0;

  for (const sale of sales ?? []) {
    const parsed = new Date(sale?.createdAt ?? "");
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }
    if (dateFilter !== ALL_SALE_DATES && toLocalDateKey(parsed) !== dateFilter) {
      continue;
    }
    const hour = parsed.getHours();
    const items = Array.isArray(sale?.items) ? sale.items : [];
    let saleHasItems = false;

    for (const line of items) {
      const name = String(line?.name ?? "").trim();
      const qty = Math.max(0, Math.floor(Number(line?.qty) || 0));
      if (name === "" || qty <= 0) {
        continue;
      }
      saleHasItems = true;
      totalUnits += qty;
      let entry = itemBuckets.get(name);
      if (!entry) {
        entry = { countsByHour: new Map(), name, totalQty: 0 };
        itemBuckets.set(name, entry);
      }
      entry.totalQty += qty;
      entry.countsByHour.set(hour, (entry.countsByHour.get(hour) ?? 0) + qty);
    }

    if (saleHasItems) {
      matchedSales += 1;
      if (hour < minHour) {
        minHour = hour;
      }
      if (hour > maxHour) {
        maxHour = hour;
      }
    }
  }

  if (matchedSales === 0 || itemBuckets.size === 0) {
    return {
      hours: [],
      matchedSales: 0,
      maxCount: 0,
      series: [],
      totalUnits: 0,
    };
  }

  // Ensure at least a 3-hour span when all sales occur within one single hour
  let startHour = minHour;
  let endHour = maxHour;
  if (startHour === endHour) {
    startHour = Math.max(0, startHour - 1);
    endHour = Math.min(23, endHour + 1);
  }

  const hours = [];
  for (let h = startHour; h <= endHour; h += 1) {
    hours.push(h);
  }

  const sortedEntries = [...itemBuckets.values()].sort(
    (a, b) => b.totalQty - a.totalQty || a.name.localeCompare(b.name)
  );

  let maxCount = 0;
  const series = sortedEntries.map((entry, index) => {
    const hourlyCounts = hours.map((h) => entry.countsByHour.get(h) ?? 0);
    const counts = cumulative ? toCumulativeCounts(hourlyCounts) : hourlyCounts;
    for (const val of counts) {
      if (val > maxCount) {
        maxCount = val;
      }
    }
    return {
      color: CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length],
      counts,
      name: entry.name,
      totalQty: entry.totalQty,
    };
  });

  return {
    hours,
    matchedSales,
    maxCount,
    series,
    totalUnits,
  };
}

// Filters sales to one local sale day (YYYY-MM-DD) or all when ALL_SALE_DATES.
// IMPORTANT: compare against LOCAL day keys (same as collectSaleDates) — never
// raw ISO prefixes, which are UTC and shift evening sales to the wrong day.
export function filterSalesByDate(sales, dateFilter) {
  if (!dateFilter || dateFilter === ALL_SALE_DATES) {
    return sales ?? [];
  }
  return (sales ?? []).filter((sale) => {
    const parsed = new Date(sale?.createdAt ?? "");
    if (Number.isNaN(parsed.getTime())) {
      return false;
    }
    return toLocalDateKey(parsed) === dateFilter;
  });
}
