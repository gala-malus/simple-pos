import type { ReactNode } from "react";
import { cn } from "../cn";

type ItemProps = {
  as?: keyof HTMLElementTagNameMap;
  variant?: "outline" | "row" | "card" | "default";
  size?: "xs" | "sm" | "md" | "default";
  title?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function Item({
  as = "div",
  variant = "row",
  size = "default",
  title,
  meta,
  actions,
  className,
  children,
}: ItemProps) {
  const Tag = as as keyof HTMLElementTagNameMap;
  const listReset = as === "li" ? "list-none" : "";

  if (variant === "card") {
    return (
      <Tag
        data-slot="item"
        data-variant="card"
        className={cn(
          "flex flex-col gap-6 overflow-hidden rounded-xl border border-border bg-card py-6 text-card-foreground transition-colors [&>[data-slot=button]:only-child]:flex-1",
          listReset,
          className
        )}
      >
        {title != null || meta != null || actions != null ? (
          <div className="flex items-center justify-between gap-2 px-4">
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

  const sizePad =
    size === "xs"
      ? "gap-2 px-2.5 py-2"
      : size === "sm"
        ? "gap-2.5 px-3 py-2.5"
        : "gap-3 px-3 py-2.5";

  if (variant === "outline") {
    return (
      <Tag
        data-slot="item"
        data-variant="outline"
        className={cn(
          "inline-flex items-center justify-between rounded-lg border border-border text-sm transition-colors",
          sizePad,
          listReset,
          className
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {title}
          {children}
        </div>
        {meta != null || actions != null ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {meta}
            {actions}
          </div>
        ) : null}
      </Tag>
    );
  }

  return (
    <Tag
      data-slot="item"
      data-variant="default"
      className={cn(
        "flex w-full items-center justify-between text-sm transition-colors",
        sizePad,
        listReset,
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {title}
        {children}
      </div>
      {meta != null || actions != null ? (
        <div className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:justify-between">
          {meta}
          {actions}
        </div>
      ) : null}
    </Tag>
  );
}
