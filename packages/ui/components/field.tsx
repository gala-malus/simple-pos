import type { ReactNode } from "react";

type FieldRender = Record<string, unknown>;

type FieldProps = {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  control?: (field: FieldRender) => ReactNode;
  gap?: number;
  className?: string;
} & Record<string, unknown>;

let counter = 0;

export function Field({
  label,
  hint,
  error,
  control,
  className = "",
  ...rest
}: FieldProps) {
  const id = `gw-field-${++counter}`;
  const field: FieldRender = {
    id,
    name: typeof label === "string" ? label : id,
    "aria-describedby": error || hint ? `${id}-desc` : undefined,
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
        <div id={`${id}-desc`} className="text-xs text-red-600">
          {error}
        </div>
      ) : hint ? (
        <div id={`${id}-desc`} className="text-xs" style={{ color: "var(--muted-foreground)" }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}
