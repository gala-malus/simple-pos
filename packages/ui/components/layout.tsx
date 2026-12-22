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

type StackProps = {
  gap?: Gap;
  as?: keyof HTMLElementTagNameMap;
  align?: string;
  grow?: boolean;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

export function Stack({
  gap,
  as = "div",
  align,
  grow = false,
  className = "",
  children,
  ...rest
}: StackProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const classes = [
    "flex flex-col list-none m-0 p-0",
    align ? ALIGN[align] ?? "" : "",
    grow ? "grow" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Tag className={classes} style={gapStyle(gap)} {...rest}>
      {children}
    </Tag>
  );
}

type RowProps = {
  align?: string;
  justify?: string;
  gap?: Gap;
  wrap?: boolean;
  className?: string;
  as?: keyof HTMLElementTagNameMap;
  children?: ReactNode;
} & Record<string, unknown>;

export function Row({
  align,
  justify,
  gap,
  wrap = true,
  className = "",
  as = "div",
  children,
  ...rest
}: RowProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const classes = [
    "flex flex-row list-none m-0 p-0",
    align ? ALIGN[align] ?? "" : "",
    justify ? JUSTIFY[justify] ?? "" : "",
    wrap ? "flex-wrap" : "flex-nowrap",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Tag className={classes} style={gapStyle(gap)} {...rest}>
      {children}
    </Tag>
  );
}

type GridProps = {
  cols?: { base?: number; sm?: number; md?: number; lg?: number } | number;
  gap?: Gap;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

// Static literal class strings so the Tailwind scanner can see them.
const GRID_COLS: Record<string, string> = {
  "1": "grid-cols-1",
  "2": "grid-cols-2",
  "3": "grid-cols-3",
  "4": "grid-cols-4",
  "1:2": "grid-cols-1 sm:grid-cols-2",
  "1:3": "grid-cols-1 sm:grid-cols-3",
  "1:4": "grid-cols-1 sm:grid-cols-4",
  "2:3": "grid-cols-2 sm:grid-cols-3",
  "2:4": "grid-cols-2 sm:grid-cols-4",
};

function colsKey(cols: GridProps["cols"]): string {
  if (typeof cols === "number") return String(cols);
  const base = cols.base ?? 1;
  const sm = cols.sm ?? base;
  const md = cols.md ?? sm;
  const lg = cols.lg ?? md;
  return `${base}:${sm}:${md}:${lg}`;
}

const GRID_COL_MAP: Record<string, string> = {
  ...GRID_COLS,
  "1:1:2:2": "grid-cols-1 md:grid-cols-2",
  "1:1:3:3": "grid-cols-1 md:grid-cols-3",
  "1:2:2:2": "grid-cols-1 sm:grid-cols-2",
  "1:2:3:3": "grid-cols-1 sm:grid-cols-3",
  "1:2:2:4": "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  "1:1:2:3": "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
  "2:2:3:3": "grid-cols-2 sm:grid-cols-3",
};

export function Grid({ cols = 1, gap, className = "", children, ...rest }: GridProps) {
  const classes = GRID_COL_MAP[colsKey(cols)] ?? GRID_COLS[String(cols)] ?? "grid-cols-1";
  return (
    <div className={`grid ${classes} ${className}`.trim()} style={gapStyle(gap)} {...rest}>
      {children}
    </div>
  );
}
