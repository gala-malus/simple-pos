import { cn } from "../cn";
import type { CSSProperties, ReactNode } from "react";

type Gap = number | string;

const gapStyle = (gap: Gap | undefined): CSSProperties | undefined => {
  if (gap == null) return undefined;
  const value = typeof gap === "number" ? `${gap * 0.25}rem` : gap;
  return { gap: value };
};

const ALIGN: Record<string, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
};
const JUSTIFY: Record<string, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
  around: "justify-around",
};

const PAD: Record<string, string> = {
  "0": "p-0",
  "1": "p-1",
  "2": "p-2",
  "3": "p-3",
  "4": "p-4",
  "5": "p-5",
  "6": "p-6",
};
const PADY: Record<string, string> = {
  "0": "py-0",
  "1": "py-1",
  "2": "py-2",
  "3": "py-3",
  "4": "py-4",
  "5": "py-5",
  "6": "py-6",
};

type CommonProps = {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
} & Record<string, unknown>;

type StackProps = {
  gap?: Gap;
  as?: keyof HTMLElementTagNameMap;
  align?: string;
  justify?: string;
  pad?: number | string;
  padY?: number | string;
  grow?: boolean;
} & CommonProps;

export function Stack({
  gap,
  as = "div",
  align,
  justify,
  pad,
  padY,
  grow = false,
  className,
  style,
  children,
  ...rest
}: StackProps) {
  const classes = [
    "flex flex-col list-none m-0",
    pad != null ? PAD[String(pad)] ?? "" : "",
    padY != null ? PADY[String(padY)] ?? "" : "",
    align ? ALIGN[align] ?? "" : "",
    justify ? JUSTIFY[justify] ?? "" : "",
    grow ? "grow" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const Tag = as as keyof HTMLElementTagNameMap;
  return (
    <Tag
      {...rest}
      className={cn(classes, className)}
      style={{ ...gapStyle(gap), ...style }}
    >
      {children}
    </Tag>
  );
}

type RowProps = {
  align?: string;
  justify?: string;
  gap?: Gap;
  wrap?: boolean;
  as?: keyof HTMLElementTagNameMap;
} & CommonProps;

export function Row({
  align,
  justify,
  gap,
  wrap = true,
  className,
  style,
  as = "div",
  children,
  ...rest
}: RowProps) {
  const classes = [
    "flex flex-row list-none m-0",
    align ? ALIGN[align] ?? "" : "",
    justify ? JUSTIFY[justify] ?? "" : "",
    wrap ? "flex-wrap" : "flex-nowrap",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const Tag = as as keyof HTMLElementTagNameMap;
  return (
    <Tag
      {...rest}
      className={cn(classes, className)}
      style={{ ...gapStyle(gap), ...style }}
    >
      {children}
    </Tag>
  );
}

type GridProps = {
  cols?: { base?: number; sm?: number; md?: number; lg?: number } | number;
  gap?: Gap;
  as?: keyof HTMLElementTagNameMap;
} & CommonProps;

// Static literal class strings so the Tailwind scanner can see them.
const GRID_COLS: Record<string, string> = {
  "1": "grid-cols-1",
  "2": "grid-cols-2",
  "3": "grid-cols-3",
  "4": "grid-cols-4",
};

function colsKey(cols: GridProps["cols"]): string {
  if (cols == null) return "1";
  if (typeof cols === "number") return String(cols);
  const base = cols.base ?? 1;
  const sm = cols.sm ?? base;
  const md = cols.md ?? sm;
  const lg = cols.lg ?? md;
  return `${base}:${sm}:${md}:${lg}`;
}

const GRID_COL_MAP: Record<string, string> = {
  ...GRID_COLS,
  "1:2:2:2": "grid-cols-1 sm:grid-cols-2",
  "1:3:3:3": "grid-cols-1 sm:grid-cols-3",
  "2:2:2:2": "grid-cols-2",
  "1:1:2:2": "grid-cols-1 md:grid-cols-2",
  "1:1:3:3": "grid-cols-1 md:grid-cols-3",
  "1:2:3:3": "grid-cols-1 sm:grid-cols-3",
  "1:2:2:4": "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  "1:1:2:3": "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
  "2:2:3:3": "grid-cols-2 sm:grid-cols-3",
};

export function Grid({
  cols = 1,
  gap,
  as,
  className,
  style,
  children,
  ...rest
}: GridProps) {
  const classes =
    GRID_COL_MAP[colsKey(cols)] ?? GRID_COLS[String(cols)] ?? "grid-cols-1";
  const Tag = (as ?? "div") as keyof HTMLElementTagNameMap;
  return (
    <Tag
      {...rest}
      className={cn(`grid ${classes} list-none m-0 p-0`, className)}
      style={{ ...gapStyle(gap), ...style }}
    >
      {children}
    </Tag>
  );
}
