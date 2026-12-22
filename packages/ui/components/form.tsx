import type { ReactNode } from "react";
import { cn } from "../cn";

type FormProps = {
  layout?: "stack" | "row" | "composer";
  gap?: number;
  error?: ReactNode;
  onSubmit?: () => void;
  className?: string;
  fields?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
};

export function Form({
  layout = "stack",
  gap,
  error,
  onSubmit,
  className,
  fields,
  actions,
  children,
}: FormProps) {
  const layoutClasses =
    layout === "row"
      ? "flex-row items-center gap-3"
      : layout === "composer"
        ? "flex-row items-end gap-2"
        : "flex-col gap-4";
  return (
    <form
      noValidate
      data-slot="form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className={cn("flex min-w-0", layoutClasses, className)}
      style={gap != null ? { gap: `${gap * 0.25}rem` } : undefined}
    >
      {fields ?? children}
      {error ? (
        <div role="alert" className="text-xs text-danger-foreground">
          {error}
        </div>
      ) : null}
      {actions}
    </form>
  );
}

export function FormActions({
  justify = "end",
  gap = 2,
  className,
  children,
}: {
  justify?: "start" | "center" | "end" | "between";
  gap?: number;
  className?: string;
  children?: ReactNode;
}) {
  const map: Record<string, string> = {
    start: "justify-start",
    center: "justify-center",
    end: "justify-end",
    between: "justify-between",
  };
  return (
    <div
      data-slot="form-actions"
      className={cn("flex flex-wrap items-center", map[justify] ?? "justify-end", className)}
      style={{ gap: `${gap * 0.25}rem` }}
    >
      {children}
    </div>
  );
}
