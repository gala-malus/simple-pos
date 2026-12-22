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
    "flex flex-col",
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
    "flex flex-row",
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

export function Grid({ cols = 1, gap, className = "", children, ...rest }: GridProps) {
  let classes = "grid";
  if (typeof cols === "number") classes += ` grid-cols-${cols}`;
  else {
    if (cols.base) classes += ` grid-cols-${cols.base}`;
    if (cols.sm) classes += ` sm:grid-cols-${cols.sm}`;
    if (cols.md) classes += ` md:grid-cols-${cols.md}`;
    if (cols.lg) classes += ` lg:grid-cols-${cols.lg}`;
  }
  return (
    <div className={`${classes} ${className}`.trim()} style={gapStyle(gap)} {...rest}>
      {children}
    </div>
  );
}
