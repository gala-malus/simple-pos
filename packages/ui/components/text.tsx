import type { CSSProperties, ReactNode } from "react";
import { cn } from "../cn";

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
} & Record<string, unknown>;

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
const TONES: Record<string, string> = {
  muted: "text-muted-foreground",
  subtle: "text-subtle-foreground",
  primary: "text-primary",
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
  className,
  children,
  ...rest
}: TextProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  return (
    <Tag
      data-slot="text"
      className={cn(
        SIZES[size] ?? SIZES.sm,
        weight ? WEIGHTS[weight] : undefined,
        tone ? TONES[tone] : undefined,
        font === "mono" ? "font-mono" : undefined,
        truncate ? "truncate" : undefined,
        className
      )}
      style={textAlign ? { textAlign } : undefined}
      aria-live={live ? "polite" : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
