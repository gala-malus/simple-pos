import type { ReactNode } from "react";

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
  className = "",
  children,
  ...rest
}: ProgressProps) {
  if (kind === "spinner") {
    const px = SIZES[size] ?? 16;
    return (
      <span
        className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`.trim()}
        style={{ width: px, height: px }}
        role="status"
        aria-label={typeof label === "string" ? label : "Loading"}
        {...rest}
      />
    );
  }
  if (kind === "badge") {
    const style =
      variant === "secondary"
        ? { background: "var(--secondary)", color: "var(--secondary-foreground)" }
        : { background: "var(--primary)", color: "var(--primary-foreground)" };
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`.trim()}
        style={style}
        {...rest}
      >
        {children ?? label}
      </span>
    );
  }
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={`w-full ${className}`.trim()} {...rest}>
      {label ? (
        <div className="mb-1 text-xs" style={{ color: "var(--muted-foreground)" }}>
          {label}
        </div>
      ) : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-(--secondary)">
        <div className="h-full rounded-full bg-(--primary)" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
