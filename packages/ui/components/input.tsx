import { forwardRef } from "react";
import { cn } from "../cn";

type InputProps = {
  kind?: "text" | "number" | "checkbox" | "toggle" | "textarea" | "color";
  className?: string;
} & Record<string, unknown>;

const baseClasses =
  "h-8 w-full rounded-lg bg-raised px-2.5 py-1 text-sm text-foreground placeholder:text-subtle-foreground outline-none border border-input focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring-subtle disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:text-base";

const merge = (base: string, extra?: string) => (extra ? `${base} ${extra}` : base);

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  function Input({ kind = "text", className, ...rest }: InputProps, ref) {
    if (kind === "textarea") {
      return (
        <textarea
          ref={ref as never}
          className={cn(baseClasses, "min-h-20 h-auto py-2", className)}
          {...rest}
        />
      );
    }
    if (kind === "toggle") {
      const { checked, onCheckedChange, className: toggleClass, ...others } = rest as {
        checked?: boolean;
        onCheckedChange?: (checked: boolean) => void;
        className?: string;
      };
      return (
        <button
          ref={ref as never}
          type="button"
          role="switch"
          aria-checked={checked === true}
          disabled={others.disabled as boolean | undefined}
          onClick={() => onCheckedChange?.(!(checked === true))}
          className={cn(
            "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
            checked ? "bg-primary" : "bg-border-muted",
            toggleClass
          )}
          {...others}
        >
          <span
            className={cn(
              "inline-block size-3 transform rounded-full transition-transform",
              checked ? "translate-x-[38px] bg-primary-foreground" : "translate-x-1 bg-foreground"
            )}
          />
        </button>
      );
    }
    if (kind === "checkbox") {
      const { onCheckedChange, className: cbClass, ...others } = rest as {
        onCheckedChange?: (checked: boolean) => void;
        className?: string;
      };
      return (
        <input
          ref={ref as never}
          type="checkbox"
          onChange={(event) => onCheckedChange?.(event.target.checked)}
          className={cn("size-4 accent-(--primary)", cbClass)}
          {...others}
        />
      );
    }
    if (kind === "color") {
      return (
        <input
          ref={ref as never}
          type="color"
          className={cn("h-9 w-14 cursor-pointer rounded-md border border-border-muted bg-transparent p-1", className)}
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
