import type { ReactNode } from "react";
import { cn } from "../cn";

type ProgressProps = {
  kind?: "spinner" | "badge" | "bar";
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "default" | "secondary";
  label?: ReactNode;
  value?: number;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

const SIZES: Record<string, number> = { xs: 12, sm: 16, md: 20, lg: 28 };

export function Progress({
  kind = "bar",
  size = "sm",
  variant = "default",
  label,
  value,
  className,
  children,
  ...rest
}: ProgressProps) {
  if (kind === "spinner") {
    const px = SIZES[size] ?? 16;
    return (
      <span
        data-slot="spinner"
        className={cn(
          "inline-block animate-spin rounded-full border-2 border-current border-t-transparent",
          className
        )}
        style={{ width: px, height: px }}
        role="status"
        aria-label={typeof label === "string" ? label : "Loading"}
        {...rest}
      />
    );
  }
  if (kind === "badge") {
    return (
      <span
        data-slot="badge"
        className={cn(
          "inline-flex min-h-5 shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
          variant === "secondary"
            ? "bg-secondary text-secondary-foreground"
            : "bg-primary text-primary-foreground",
          className
        )}
        {...rest}
      >
        {children ?? label}
      </span>
    );
  }
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={cn("w-full", className)} {...rest}>
      {label ? (
        <div className="mb-1 text-xs text-muted-foreground">{label}</div>
      ) : null}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
