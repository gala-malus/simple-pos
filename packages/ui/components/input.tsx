import { forwardRef } from "react";

type InputProps = {
  kind?: "text" | "number" | "checkbox" | "toggle" | "textarea" | "color";
  className?: string;
} & Record<string, unknown>;

const baseClasses =
  "w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-ring disabled:opacity-50";

const merge = (base: string, extra?: string) =>
  extra ? `${base} ${extra}` : base;

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  function Input({ kind = "text", className, ...rest }: InputProps, ref) {
    if (kind === "textarea") {
      return (
        <textarea
          ref={ref as never}
          className={merge(`${baseClasses} min-h-20`, className as string)}
          {...rest}
        />
      );
    }
    if (kind === "toggle") {
      const { checked, onCheckedChange, ...others } = rest as {
        checked?: boolean;
        onCheckedChange?: (checked: boolean) => void;
      };
      return (
        <button
          ref={ref as never}
          type="button"
          role="switch"
          aria-checked={checked === true}
          disabled={others.disabled as boolean | undefined}
          onClick={() => onCheckedChange?.(!(checked === true))}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
            checked ? "bg-primary" : "bg-border-muted"
          } ${className ?? ""}`.trim()}
          {...others}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      );
    }
    if (kind === "checkbox") {
      const { onCheckedChange, ...others } = rest as {
        onCheckedChange?: (checked: boolean) => void;
      };
      return (
        <input
          ref={ref as never}
          type="checkbox"
          onChange={(event) => onCheckedChange?.(event.target.checked)}
          className={merge("size-4 accent-(--primary)", className as string)}
          {...rest}
        />
      );
    }
    if (kind === "color") {
      return (
        <input
          ref={ref as never}
          type="color"
          className={merge("h-9 w-14 cursor-pointer rounded-md border border-border-muted bg-transparent p-1", className as string)}
          {...rest}
        />
      );
    }
    const type = kind === "number" ? "number" : "text";
    return (
      <input
        ref={ref as never}
        type={type}
        className={merge(baseClasses, className as string)}
        {...rest}
      />
    );
  }
);
