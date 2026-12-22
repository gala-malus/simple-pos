import type { CSSProperties, ReactNode } from "react";

type TextProps = {
  as?: keyof HTMLElementTagNameMap;
  size?: "xs" | "sm" | "base" | "lg" | "xl";
  tone?: "default" | "muted" | "subtle" | "primary";
  weight?: "normal" | "medium" | "semibold" | "bold";
  font?: "sans" | "mono";
  truncate?: boolean;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

const SIZES: Record<string, string> = {
  xs: "text-xs",
  sm: "text-sm",
  base: "text-base",
  lg: "text-lg",
  xl: "text-xl",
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
  as = "span",
  size = "sm",
  tone,
  weight,
  font,
  truncate = false,
  className = "",
  children,
  ...rest
}: TextProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const classes = [
    SIZES[size] ?? SIZES.sm,
    weight ? WEIGHTS[weight] ?? "" : "",
    font === "mono" ? "font-mono" : "",
    truncate ? "truncate" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const style: CSSProperties = tone ? { ...(TONES[tone] ?? {}) } : {};
  return (
    <Tag className={classes} style={style} {...rest}>
      {children}
    </Tag>
  );
}
