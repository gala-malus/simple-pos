import type { ReactNode } from "react";

type FormProps = {
  layout?: "stack" | "row";
  variant?: string;
  justify?: string;
  gap?: number;
  type?: string;
  onSubmit?: () => void;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

export function Form({
  layout = "stack",
  justify,
  gap = 3,
  onSubmit,
  className = "",
  children,
  ...rest
}: FormProps) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className={[
        "flex",
        layout === "row" ? "flex-row items-center" : "flex-col",
        justify === "end" ? "justify-end" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ gap: gap * 0.25 + "rem" }}
      {...rest}
    >
      {children}
    </form>
  );
}

export function FormActions({
  justify = "end",
  children,
  ...rest
}: {
  justify?: "start" | "center" | "end" | "between";
  children?: ReactNode;
} & Record<string, unknown>) {
  const map: Record<string, string> = {
    start: "justify-start",
    center: "justify-center",
    end: "justify-end",
    between: "justify-between",
  };
  return (
    <div className={`flex flex-wrap items-center gap-2 ${map[justify] ?? ""}`} {...rest}>
      {children}
    </div>
  );
}
