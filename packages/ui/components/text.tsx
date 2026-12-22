import type { CSSProperties, ReactNode } from "react";

type TextProps = {
  as?: keyof HTMLElementTagNameMap;
  size?: "xs" | "sm" | "base" | "lg" | "xl" | "display";
  tone?: "default" | "muted" | "subtle" | "primary";
  weight?: "normal" | "medium" | "semibold" | "bold";
  font?: "sans" | "mono";
  truncate?: boolean;
  live?: boolean;
  textAlign?: CSSProperties["textAlign"];
  className?: string;
  children?: ReactNode;
};

const SIZES: Record<string, string> = {
  xs: "text-xs",
  sm: "text-sm",
  base: "text-base",
  lg: "text-lg",
  xl: "text-xl",
  display: "text-3xl font-semibold tracking-tight",
};
const WEIGHTS: Record<string, string> = {
  normal: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
  bold: "font-bold",
};
const TONES: Record<string, CSSProperties> = {
  muted: { color: "var(--muted-foreground)" },
  subtle: { color: "var(--subtle-foreground)" },
  primary: { color: "var(--primary)" },
};

export function Text({
  as = "p",
  size = "sm",
  tone,
  weight,
  font,
  truncate = false,
  live = false,
  textAlign,
  className = "",
  children,
}: TextProps) {
  const classes = [
    SIZES[size] ?? SIZES.sm,
    weight ? WEIGHTS[weight] ?? "" : "",
    font === "mono" ? "font-mono" : "",
    truncate ? "truncate" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const style: CSSProperties = {
    ...(tone ? TONES[tone] ?? {} : {}),
    ...(textAlign ? { textAlign } : {}),
  };
  const Tag = as as keyof HTMLElementTagNameMap;
  return (
    <Tag className={classes} style={style} aria-live={live ? "polite" : undefined}>
      {children}
    </Tag>
  );
}
