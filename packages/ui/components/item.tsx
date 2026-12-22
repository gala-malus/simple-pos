import type { ReactNode } from "react";

type ItemProps = {
  as?: keyof HTMLElementTagNameMap;
  variant?: "outline" | "row" | "card" | "default";
  size?: "xs" | "sm" | "md" | "lg";
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

const VARIANTS: Record<string, string> = {
  outline: "border border-(--border) rounded-lg bg-(--card)",
  row: "border border-(--border-muted) rounded-lg bg-(--card)",
  card: "rounded-xl bg-(--card) shadow-sm",
  default: "rounded-lg bg-(--card)",
};

export function Item({
  as = "div",
  variant = "default",
  size = "md",
  title,
  actions,
  className = "",
  children,
  ...rest
}: ItemProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const pad = size === "xs" ? "p-2" : size === "sm" ? "p-2.5" : "p-3";
  const listReset = as === "li" ? "list-none" : "";
  return (
    <Tag
      className={`${VARIANTS[variant] ?? VARIANTS.default} ${pad} ${listReset} ${className}`.trim()}
      {...rest}
    >
      {actions != null || title != null ? (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">{title}</div>
          {actions}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
