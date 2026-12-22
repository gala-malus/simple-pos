import { useApp, useCollection } from "@goodwork/app-sdk";
import { Button } from "@goodwork/ui/components/button";
import { Choice } from "@goodwork/ui/components/choice";
import { Field } from "@goodwork/ui/components/field";
import { Input } from "@goodwork/ui/components/input";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import { Settings, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  ALL_SALE_DATES,
  DEFAULT_CHART_SETTINGS,
  buildHourlyItemPerformance,
  buildNiceIntegerTicks,
  collectSaleDates,
  formatHourLabel,
  formatHourRangeLabel,
  parseChartSettings,
  serializeChartSettings,
} from "../history-chart-core.js";
import type { ChartKind, ChartSettings } from "../history-chart-core.js";
import type { Sale } from "../pos-logic";

interface ItemPerformanceChartProps {
  sales: readonly Sale[];
}

const CHART_SETTINGS_STORAGE_KEY = "pos:history-chart-settings:v1";
let memoryChartSettings: ChartSettings = { ...DEFAULT_CHART_SETTINGS };

function loadLocalChartSettings(): ChartSettings {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = window.localStorage.getItem(CHART_SETTINGS_STORAGE_KEY);
      if (saved !== null) {
        const parsed = parseChartSettings(saved);
        memoryChartSettings = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to in-memory settings when localStorage is unavailable
  }
  return { ...memoryChartSettings };
}

function saveLocalChartSettings(next: ChartSettings): void {
  memoryChartSettings = { ...next };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(
        CHART_SETTINGS_STORAGE_KEY,
        serializeChartSettings(next)
      );
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

const CHART_WIDTH = 640;
const CHART_HEIGHT = 230;
const PAD_LEFT = 36;
const PAD_RIGHT = 18;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

const DEFAULT_VISIBLE_LIMIT = 5;

const CHART_KIND_OPTIONS: readonly { label: string; value: ChartKind }[] = [
  { label: "Line chart", value: "line" },
  { label: "Bar chart (grouped)", value: "bar" },
  { label: "Bar chart (stacked)", value: "stacked-bar" },
];

const PERSONAL_PREF_ID = "history-chart";

export function ItemPerformanceChart({ sales }: ItemPerformanceChartProps) {
  const app = useApp();
  const chartPrefsCollection = useCollection("chartPrefs");
  const canPersistPersonal =
    app.role === "editor" && app.connection === "connected";

  const [initialSettings] = useState<ChartSettings>(() =>
    loadLocalChartSettings()
  );
  const [dateFilter, setDateFilter] = useState<string>(
    initialSettings.dateFilter
  );
  const [chartKind, setChartKind] = useState<ChartKind>(
    initialSettings.chartKind
  );
  const [cumulative, setCumulative] = useState<boolean>(
    initialSettings.cumulative
  );
  const [selectedNames, setSelectedNames] = useState<string[] | null>(null);
  const hydratedFromPersonalRef = useRef(false);

  const savedPersonalPref = useMemo(() => {
    const match =
      chartPrefsCollection.items.find((item) => item.id === PERSONAL_PREF_ID) ??
      chartPrefsCollection.items[0];
    if (!match) {
      return null;
    }
    return parseChartSettings(
      JSON.stringify({
        chartKind: match.value.chartKind,
        cumulative: match.value.cumulative,
        dateFilter: match.value.dateFilter,
      })
    );
  }, [chartPrefsCollection.items]);

  useEffect(() => {
    if (hydratedFromPersonalRef.current || !savedPersonalPref) {
      return;
    }
    hydratedFromPersonalRef.current = true;
    setChartKind(savedPersonalPref.chartKind);
    setCumulative(savedPersonalPref.cumulative);
    setDateFilter(savedPersonalPref.dateFilter);
    saveLocalChartSettings(savedPersonalPref);
  }, [savedPersonalPref]);

  function updateChartSettings(patch: Partial<ChartSettings>) {
    const next: ChartSettings = {
      chartKind: patch.chartKind ?? chartKind,
      cumulative: patch.cumulative ?? cumulative,
      dateFilter: patch.dateFilter ?? dateFilter,
    };
    hydratedFromPersonalRef.current = true;
    setChartKind(next.chartKind);
    setCumulative(next.cumulative);
    setDateFilter(next.dateFilter);
    saveLocalChartSettings(next);
    if (canPersistPersonal) {
      void chartPrefsCollection
        .put(PERSONAL_PREF_ID, {
          chartKind: next.chartKind,
          cumulative: next.cumulative,
          dateFilter: next.dateFilter,
        })
        .catch(() => {
          // Local storage and in-memory fallback already hold the updated setting
        });
    }
  }
  const [hoveredHourIndex, setHoveredHourIndex] = useState<number | null>(null);
  const [lockedHourIndex, setLockedHourIndex] = useState<number | null>(null);
  const [hoveredSeriesName, setHoveredSeriesName] = useState<string | null>(
    null
  );

  const saleDates = useMemo(() => collectSaleDates(sales), [sales]);
  const effectiveDateFilter =
    dateFilter === ALL_SALE_DATES || saleDates.includes(dateFilter)
      ? dateFilter
      : ALL_SALE_DATES;

  const performance = useMemo(
    () =>
      buildHourlyItemPerformance(sales, effectiveDateFilter, { cumulative }),
    [sales, effectiveDateFilter, cumulative]
  );

  const availableNames = useMemo(
    () => performance.series.map((item) => item.name),
    [performance.series]
  );

  const defaultSelectedSet = useMemo(() => {
    const limit =
      availableNames.length <= 6
        ? availableNames.length
        : DEFAULT_VISIBLE_LIMIT;
    return new Set(availableNames.slice(0, limit));
  }, [availableNames]);

  const activeNameSet = useMemo(() => {
    if (selectedNames === null) {
      return defaultSelectedSet;
    }
    const valid = selectedNames.filter((name) => availableNames.includes(name));
    return new Set(valid);
  }, [selectedNames, availableNames, defaultSelectedSet]);

  const visibleSeries = useMemo(
    () => performance.series.filter((item) => activeNameSet.has(item.name)),
    [performance.series, activeNameSet]
  );

  const hours = performance.hours;

  const visibleMaxCount = useMemo(() => {
    if (chartKind === "stacked-bar") {
      let maxStack = 0;
      for (let i = 0; i < hours.length; i += 1) {
        let sum = 0;
        for (const item of visibleSeries) {
          sum += item.counts[i] ?? 0;
        }
        if (sum > maxStack) {
          maxStack = sum;
        }
      }
      return maxStack;
    }
    let maxVal = 0;
    for (const item of visibleSeries) {
      for (const count of item.counts) {
        if (count > maxVal) {
          maxVal = count;
        }
      }
    }
    return maxVal;
  }, [chartKind, hours.length, visibleSeries]);

  const { maxTick, ticks: yTicks } = useMemo(
    () => buildNiceIntegerTicks(Math.max(1, visibleMaxCount), 4),
    [visibleMaxCount]
  );

  const activeHourIndex =
    hoveredHourIndex !== null && hoveredHourIndex < hours.length
      ? hoveredHourIndex
      : lockedHourIndex !== null && lockedHourIndex < hours.length
        ? lockedHourIndex
        : null;

  if (performance.series.length === 0 || hours.length === 0) {
    return null;
  }

  const isBarMode = chartKind === "bar" || chartKind === "stacked-bar";
  const slotWidth = isBarMode
    ? PLOT_WIDTH / Math.max(1, hours.length)
    : hours.length > 1
      ? PLOT_WIDTH / (hours.length - 1)
      : PLOT_WIDTH;

  function getX(index: number): number {
    if (isBarMode) {
      return PAD_LEFT + (index + 0.5) * slotWidth;
    }
    if (hours.length <= 1) {
      return PAD_LEFT + PLOT_WIDTH / 2;
    }
    return PAD_LEFT + (index / (hours.length - 1)) * PLOT_WIDTH;
  }

  function getY(value: number): number {
    const safeMax = Math.max(1, maxTick);
    return PAD_TOP + PLOT_HEIGHT - (value / safeMax) * PLOT_HEIGHT;
  }

  function toggleSeries(name: string) {
    setSelectedNames((current) => {
      const base =
        current === null
          ? [...defaultSelectedSet]
          : current.filter((item) => availableNames.includes(item));
      if (base.includes(name)) {
        return base.filter((item) => item !== name);
      }
      return [...base, name];
    });
  }

  const labelStep = hours.length > 12 ? 3 : hours.length > 7 ? 2 : 1;

  const activeHour =
    activeHourIndex !== null ? (hours[activeHourIndex] ?? null) : null;
  const activeHourBreakdown =
    activeHourIndex !== null
      ? visibleSeries
          .map((item) => ({
            color: item.color,
            count: item.counts[activeHourIndex] ?? 0,
            name: item.name,
          }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      : [];
  const activeHourTotal = activeHourBreakdown.reduce(
    (sum, item) => sum + item.count,
    0
  );

  const dateFilterOptions = [
    { label: `All days (${String(saleDates.length)})`, value: ALL_SALE_DATES },
    ...saleDates.map((day) => ({ label: day, value: day })),
  ];

  const chartKindAriaName =
    chartKind === "bar"
      ? "Grouped bar chart"
      : chartKind === "stacked-bar"
        ? "Stacked bar chart"
        : "Line chart";

  const modeSummaryParts: string[] = [];
  if (chartKind === "bar") {
    modeSummaryParts.push("Bar chart");
  } else if (chartKind === "stacked-bar") {
    modeSummaryParts.push("Stacked bar");
  }
  if (cumulative) {
    modeSummaryParts.push("Cumulative");
  }
  if (effectiveDateFilter !== ALL_SALE_DATES) {
    modeSummaryParts.push(effectiveDateFilter);
  }

  const idleSubtitle =
    modeSummaryParts.length > 0
      ? `${modeSummaryParts.join(" · ")} · Tap or hover an hour to inspect.`
      : "Items sold per hour · Tap or hover an hour to inspect.";

  const baselineY = getY(0);
  const barGroupWidth = Math.min(48, Math.max(12, slotWidth * 0.72));
  const groupedGap = visibleSeries.length > 1 ? 2 : 0;
  const singleGroupedBarWidth = Math.max(
    4,
    (barGroupWidth - groupedGap * Math.max(0, visibleSeries.length - 1)) /
      Math.max(1, visibleSeries.length)
  );
  const stackedBarWidth = Math.min(34, Math.max(12, slotWidth * 0.56));

  return (
    <Stack
      as="section"
      gap={3}
      pad={4}
      aria-label="Item performance over time"
      className="border-border-muted bg-card rounded-xl border"
    >
      <Row justify="between" align="center" gap={3} wrap={false}>
        <Row gap={2} align="center" wrap={false} className="min-w-0">
          <TrendingUp
            className="text-muted-foreground size-4 shrink-0"
            aria-hidden="true"
          />
          <Stack gap={0} className="min-w-0">
            <Text as="h3" size="sm" weight="semibold" truncate>
              Item performance by hour
            </Text>
            <Text size="xs" tone="muted">
              {activeHour !== null
                ? cumulative
                  ? `Up to ${String(activeHour).padStart(2, "0")}:59 · ${String(activeHourTotal)} ${activeHourTotal === 1 ? "item" : "items"} sold total`
                  : `${formatHourRangeLabel(activeHour)} · ${String(activeHourTotal)} ${activeHourTotal === 1 ? "item" : "items"} sold`
                : idleSubtitle}
            </Text>
          </Stack>
        </Row>

        <Overlay
          mode="popover"
          title="Chart settings"
          description="Choose how hourly item performance is displayed."
          trigger={
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Chart settings"
              title="Chart settings"
              icon={<Settings className="size-4" />}
            />
          }
          body={
            <Stack gap={3} className="pt-2">
              <Field
                label="Chart type"
                control={(field) => (
                  <Choice
                    {...field}
                    label="Chart type"
                    value={chartKind}
                    options={CHART_KIND_OPTIONS}
                    onValueChange={(next) => {
                      if (
                        next === "line" ||
                        next === "bar" ||
                        next === "stacked-bar"
                      ) {
                        updateChartSettings({ chartKind: next });
                      }
                    }}
                  />
                )}
              />

              <Row
                justify="between"
                align="center"
                gap={3}
                wrap={false}
                className="border-border-muted border-t pt-3"
              >
                <Stack gap={0}>
                  <Text as="span" size="xs" weight="medium">
                    Cumulative count
                  </Text>
                  <Text size="xs" tone="muted">
                    Running total across hours instead of count per hour.
                  </Text>
                </Stack>
                <Input
                  id="chart-cumulative-checkbox"
                  kind="checkbox"
                  aria-label="Cumulative count"
                  checked={cumulative}
                  onCheckedChange={(checked) =>
                    updateChartSettings({ cumulative: Boolean(checked) })
                  }
                />
              </Row>

              {saleDates.length > 1 ? (
                <Stack className="border-border-muted border-t pt-3">
                  <Field
                    label="Date"
                    control={(field) => (
                      <Choice
                        {...field}
                        label="Filter chart by date"
                        value={effectiveDateFilter}
                        options={dateFilterOptions}
                        onValueChange={(next) => {
                          updateChartSettings({
                            dateFilter: next ?? ALL_SALE_DATES,
                          });
                          setHoveredHourIndex(null);
                          setLockedHourIndex(null);
                        }}
                      />
                    )}
                  />
                </Stack>
              ) : null}
            </Stack>
          }
        />
      </Row>

      {activeHour !== null && activeHourBreakdown.length > 0 ? (
        <Row
          gap={2}
          align="center"
          className="border-border-muted bg-muted/50 rounded-lg border px-3 py-1.5"
        >
          <Text as="span" size="xs" font="mono" weight="semibold">
            {formatHourLabel(activeHour)}
          </Text>
          {activeHourBreakdown.map((entry) => (
            <Row
              key={entry.name}
              gap={1}
              align="center"
              wrap={false}
              className={entry.count === 0 ? "opacity-55" : undefined}
            >
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <Text as="span" size="xs" truncate>
                {entry.name}
              </Text>
              <Text as="span" size="xs" font="mono" weight="semibold">
                {entry.count}
              </Text>
            </Row>
          ))}
        </Row>
      ) : null}

      <div className="w-full overflow-hidden">
        <svg
          role="img"
          aria-label={`${chartKindAriaName} of ${cumulative ? "cumulative " : ""}item counts sold by hour of day (${String(visibleSeries.length)} ${visibleSeries.length === 1 ? "item" : "items"} shown)`}
          viewBox={`0 0 ${String(CHART_WIDTH)} ${String(CHART_HEIGHT)}`}
          className="block h-auto w-full select-none"
          onMouseLeave={() => setHoveredHourIndex(null)}
        >
          {/* Horizontal grid lines and Y-axis ticks */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  x2={CHART_WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={tick === 0 ? 0.28 : 0.12}
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="currentColor"
                  fillOpacity={0.72}
                  fontSize="11"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X-axis hour labels */}
          {hours.map((hour, index) => {
            const showLabel =
              index === 0 ||
              index === hours.length - 1 ||
              index % labelStep === 0 ||
              index === activeHourIndex;
            if (!showLabel) {
              return null;
            }
            const x = getX(index);
            const isHighlighted = index === activeHourIndex;
            return (
              <text
                key={hour}
                x={x}
                y={CHART_HEIGHT - 8}
                textAnchor="middle"
                fill="currentColor"
                fillOpacity={isHighlighted ? 1 : 0.72}
                fontWeight={isHighlighted ? 700 : 400}
                fontSize="11"
                fontFamily="var(--font-mono, monospace)"
              >
                {formatHourLabel(hour)}
              </text>
            );
          })}

          {/* Active hour highlight (vertical crosshair for line, soft band for bar) */}
          {activeHourIndex !== null ? (
            isBarMode ? (
              <rect
                x={getX(activeHourIndex) - slotWidth * 0.45}
                y={PAD_TOP}
                width={slotWidth * 0.9}
                height={PLOT_HEIGHT}
                rx={4}
                fill="currentColor"
                fillOpacity={0.08}
              />
            ) : (
              <line
                x1={getX(activeHourIndex)}
                x2={getX(activeHourIndex)}
                y1={PAD_TOP}
                y2={PAD_TOP + PLOT_HEIGHT}
                stroke="currentColor"
                strokeOpacity={0.35}
                strokeDasharray="4 3"
                strokeWidth={1.25}
              />
            )
          ) : null}

          {/* Line chart series */}
          {chartKind === "line"
            ? visibleSeries.map((item) => {
                const isEmphasized = hoveredSeriesName === item.name;
                const isDimmed =
                  hoveredSeriesName !== null && hoveredSeriesName !== item.name;
                const pathData = item.counts
                  .map((count, index) => {
                    const prefix = index === 0 ? "M" : "L";
                    return `${prefix}${getX(index).toFixed(1)} ${getY(count).toFixed(1)}`;
                  })
                  .join(" ");

                return (
                  <g
                    key={item.name}
                    opacity={isDimmed ? 0.22 : 1}
                    style={{ transition: "opacity 140ms ease" }}
                  >
                    <path
                      d={pathData}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={isEmphasized ? 3.25 : 2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {item.counts.map((count, index) => {
                      const isActivePoint = index === activeHourIndex;
                      if (count === 0 && !isActivePoint) {
                        return null;
                      }
                      return (
                        <circle
                          key={`${item.name}-${String(hours[index])}`}
                          cx={getX(index)}
                          cy={getY(count)}
                          r={isActivePoint ? 5 : 3.25}
                          fill={item.color}
                          stroke="#ffffff"
                          strokeWidth={isActivePoint ? 2 : 1.25}
                        />
                      );
                    })}
                  </g>
                );
              })
            : null}

          {/* Grouped bar chart series */}
          {chartKind === "bar"
            ? hours.map((hour, hourIndex) => {
                const cx = getX(hourIndex);
                const startX = cx - barGroupWidth / 2;
                return (
                  <g key={`bar-group-${String(hour)}`}>
                    {visibleSeries.map((item, seriesIndex) => {
                      const count = item.counts[hourIndex] ?? 0;
                      if (count <= 0) {
                        return null;
                      }
                      const isDimmed =
                        hoveredSeriesName !== null &&
                        hoveredSeriesName !== item.name;
                      const barY = getY(count);
                      const barH = Math.max(2, baselineY - barY);
                      const barX =
                        startX +
                        seriesIndex * (singleGroupedBarWidth + groupedGap);
                      return (
                        <rect
                          key={`${item.name}-${String(hour)}`}
                          x={barX}
                          y={barY}
                          width={singleGroupedBarWidth}
                          height={barH}
                          rx={2}
                          fill={item.color}
                          opacity={isDimmed ? 0.22 : 0.92}
                          style={{ transition: "opacity 140ms ease" }}
                        />
                      );
                    })}
                  </g>
                );
              })
            : null}

          {/* Stacked bar chart series */}
          {chartKind === "stacked-bar"
            ? hours.map((hour, hourIndex) => {
                const cx = getX(hourIndex);
                const barX = cx - stackedBarWidth / 2;
                let cumulativeValue = 0;
                return (
                  <g key={`stack-group-${String(hour)}`}>
                    {visibleSeries.map((item) => {
                      const count = item.counts[hourIndex] ?? 0;
                      if (count <= 0) {
                        return null;
                      }
                      const isDimmed =
                        hoveredSeriesName !== null &&
                        hoveredSeriesName !== item.name;
                      const prevY = getY(cumulativeValue);
                      cumulativeValue += count;
                      const nextY = getY(cumulativeValue);
                      const segH = Math.max(1.5, prevY - nextY);
                      return (
                        <rect
                          key={`${item.name}-${String(hour)}`}
                          x={barX}
                          y={nextY}
                          width={stackedBarWidth}
                          height={segH}
                          rx={1.5}
                          fill={item.color}
                          stroke="#ffffff"
                          strokeWidth={0.75}
                          opacity={isDimmed ? 0.22 : 0.92}
                          style={{ transition: "opacity 140ms ease" }}
                        />
                      );
                    })}
                  </g>
                );
              })
            : null}

          {/* Interactive hit columns per hour (mouse hover + tap/click) */}
          {hours.map((hour, index) => {
            const cx = getX(index);
            const left = Math.max(PAD_LEFT, cx - slotWidth / 2);
            const right = Math.min(CHART_WIDTH - PAD_RIGHT, cx + slotWidth / 2);
            const width = Math.max(12, right - left);
            return (
              <rect
                key={`hit-${String(hour)}`}
                x={left}
                y={PAD_TOP}
                width={width}
                height={PLOT_HEIGHT}
                fill="transparent"
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${formatHourRangeLabel(hour)}`}
                onMouseEnter={() => setHoveredHourIndex(index)}
                onFocus={() => setHoveredHourIndex(index)}
                onBlur={() => setHoveredHourIndex(null)}
                onClick={() =>
                  setLockedHourIndex((current) =>
                    current === index ? null : index
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setLockedHourIndex((current) =>
                      current === index ? null : index
                    );
                  }
                }}
              />
            );
          })}
        </svg>
      </div>

      {/* Interactive item legend */}
      <Row gap={1} align="center" justify="between">
        <Row gap={1} align="center">
          {performance.series.map((item) => {
            const isSelected = activeNameSet.has(item.name);
            return (
              <Button
                key={item.name}
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={isSelected}
                className={
                  isSelected
                    ? "h-7 gap-1.5 rounded-full px-2.5 text-xs"
                    : "h-7 gap-1.5 rounded-full px-2.5 text-xs opacity-45"
                }
                onClick={() => toggleSeries(item.name)}
                onMouseEnter={() =>
                  setHoveredSeriesName(isSelected ? item.name : null)
                }
                onMouseLeave={() => setHoveredSeriesName(null)}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <Text as="span" size="xs" weight="medium">
                  {item.name}
                </Text>
                <Text as="span" size="xs" font="mono" tone="muted">
                  {item.totalQty}
                </Text>
              </Button>
            );
          })}
        </Row>

        {performance.series.length > 1 ? (
          <Row gap={1} align="center" wrap={false}>
            {visibleSeries.length < performance.series.length ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setSelectedNames([...availableNames])}
              >
                Show all
              </Button>
            ) : null}
            {performance.series.length > DEFAULT_VISIBLE_LIMIT &&
            visibleSeries.length !== DEFAULT_VISIBLE_LIMIT ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() =>
                  setSelectedNames(
                    availableNames.slice(0, DEFAULT_VISIBLE_LIMIT)
                  )
                }
              >
                Top {DEFAULT_VISIBLE_LIMIT}
              </Button>
            ) : null}
          </Row>
        ) : null}
      </Row>
    </Stack>
  );
}
