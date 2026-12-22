import type { ReactNode } from "react";

type FormProps = {
  layout?: "stack" | "row" | "composer";
  justify?: "start" | "center" | "end" | "between";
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
  justify = "start",
  gap = 3,
  error,
  onSubmit,
  className = "",
  fields,
  actions,
  children,
}: FormProps) {
  const layoutClasses =
    layout === "row"
      ? "flex flex-row items-center"
      : layout === "composer"
        ? "flex flex-row items-end"
        : "flex flex-col";
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className={`flex ${layoutClasses} ${className}`.trim()}
      style={{ gap: gap * 0.25 + "rem" }}
    >
      <div className="contents">{fields ?? children}</div>
      {error ? (
        <div role="alert" className="text-xs text-destructive">
          {error}
        </div>
      ) : null}
      {actions ? (
        <FormActions justify={justify}>{actions}</FormActions>
      ) : null}
    </form>
  );
}

export function FormActions({
  justify = "end",
  className = "",
  children,
}: {
  justify?: "start" | "center" | "end" | "between";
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
    <div className={`flex flex-wrap items-center gap-2 ${map[justify] ?? ""} ${className}`.trim()}>
      {children}
    </div>
  );
}
