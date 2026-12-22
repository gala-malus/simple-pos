import type { ReactNode } from "react";

type ItemProps = {
  as?: keyof HTMLElementTagNameMap;
  variant?: "outline" | "row" | "card" | "default";
  size?: "xs" | "sm" | "md";
  title?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
};

const VARIANTS: Record<string, string> = {
  outline: "border border-border rounded-lg bg-card",
  row: "bg-card",
  card: "rounded-xl bg-card shadow-sm",
  default: "rounded-lg bg-card",
};

export function Item({
  as = "div",
  variant = "default",
  size = "md",
  title,
  meta,
  actions,
  className = "",
  children,
}: ItemProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const pad = size === "xs" ? "p-2" : size === "sm" ? "p-2.5" : "p-3";
  const listReset = as === "li" ? "list-none" : "";

  // Flat row: content and actions share one flex line (used inside divide lists).
  if (variant === "row") {
    return (
      <Tag
        className={`flex items-center justify-between gap-2 ${pad} ${listReset} ${className}`.trim()}
      >
        <div className="flex min-w-0 items-center gap-2">
          {title}
          {children}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {meta}
          {actions}
        </div>
      </Tag>
    );
  }

  return (
    <Tag
      className={`${VARIANTS[variant] ?? VARIANTS.default} ${pad} ${listReset} ${className}`.trim()}
    >
      {title != null || meta != null || actions != null ? (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">{title}</div>
          <div className="flex shrink-0 items-center gap-2">
            {meta}
            {actions}
          </div>
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
