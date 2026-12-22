import { useId } from "react";
import type { ReactNode } from "react";

type FieldProps = {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  control?: (field: Record<string, unknown>) => ReactNode;
  className?: string;
} & Record<string, unknown>;

export function Field({
  label,
  hint,
  error,
  control,
  className = "",
  ...rest
}: FieldProps) {
  const id = useId();
  const descId = error || hint ? `${id}-desc` : undefined;
  const field = {
    id,
    name: typeof label === "string" ? label : id,
    "aria-describedby": descId,
    "aria-invalid": error ? true : undefined,
  };
  return (
    <div className={`flex flex-col gap-1.5 ${className}`.trim()} {...rest}>
      {label != null ? (
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
      ) : null}
      {control ? control(field) : null}
      {error ? (
        <div id={`${id}-desc`} role="alert" className="text-xs text-destructive">
          {error}
        </div>
      ) : null}
      {hint ? (
        <div id={descId ?? `${id}-hint`} className="text-xs" style={{ color: "var(--muted-foreground)" }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}
