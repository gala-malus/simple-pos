import type { Sale } from "./pos-logic";

export const ALL_SALE_DATES: string;
export const CHART_SERIES_COLORS: readonly string[];

export type ChartKind = "line" | "bar" | "stacked-bar";

export interface ChartSettings {
  chartKind: ChartKind;
  cumulative: boolean;
  dateFilter: string;
}

export const DEFAULT_CHART_SETTINGS: Readonly<ChartSettings>;
export function parseChartSettings(raw: string | null | undefined): ChartSettings;
export function serializeChartSettings(
  settings: Partial<ChartSettings>
): string;

export interface HourlyItemSeries {
  name: string;
  color: string;
  totalQty: number;
  counts: number[];
}

export interface HourlyItemPerformance {
  hours: number[];
  series: HourlyItemSeries[];
  maxCount: number;
  totalUnits: number;
  matchedSales: number;
}

export function formatHourLabel(hour: number): string;
export function formatHourRangeLabel(hour: number): string;
export function collectSaleDates(sales: readonly Sale[]): string[];
export function buildNiceIntegerTicks(
  maxValue: number,
  targetCount?: number
): { maxTick: number; ticks: number[] };
export function toCumulativeCounts(counts: readonly number[]): number[];
export function buildHourlyItemPerformance(
  sales: readonly Sale[],
  dateFilter?: string,
  options?: { cumulative?: boolean }
): HourlyItemPerformance;
export declare function localDateKey(date: Date): string;
export declare function filterSalesByDate<T extends { createdAt: string }>(
  sales: readonly T[] | null | undefined,
  dateFilter: string
): T[];
