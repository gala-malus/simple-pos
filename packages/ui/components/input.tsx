import { forwardRef } from "react";
import { cn } from "../cn";

type InputProps = {
  kind?: "text" | "number" | "checkbox" | "toggle" | "textarea" | "color";
  className?: string;
} & Record<string, unknown>;

const baseClasses =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-raised px-2.5 py-1 text-sm text-foreground placeholder:text-subtle-foreground transition-[color,background-color,border-color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring-subtle disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground pointer-coarse:min-h-11 pointer-coarse:text-base";

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  function Input({ kind = "text", className, ...rest }: InputProps, ref) {
    if (kind === "textarea") {
      return (
        <textarea
          ref={ref as never}
          className={cn(baseClasses, "h-auto min-h-20 py-2", className)}
          {...rest}
        />
      );
    }
    if (kind === "toggle") {
      const { checked, onCheckedChange, disabled, ...others } = rest as {
        checked?: boolean;
        onCheckedChange?: (checked: boolean) => void;
        disabled?: boolean;
      };
      return (
        <button
          ref={ref as never}
          type="button"
          role="switch"
          aria-checked={checked === true}
          disabled={disabled}
          onClick={() => onCheckedChange?.(!(checked === true))}
          className={cn(
            "relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
            checked
              ? "border-transparent bg-primary"
              : "border-input bg-raised",
            className
          )}
          {...others}
        >
          <span
            className={cn(
              "inline-block size-3 rounded-full transition-transform",
              checked
                ? "translate-x-[36px] bg-primary-foreground"
                : "translate-x-1.5 bg-foreground"
            )}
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
          className={cn("size-4 rounded-xs accent-(--primary)", className)}
          {...others}
        />
      );
    }
    if (kind === "color") {
      return (
        <input
          ref={ref as never}
          type="color"
          className={cn(
            "h-9 w-11 shrink-0 cursor-pointer rounded-md border border-input bg-raised p-1",
            className
          )}
          {...rest}
        />
      );
    }
    const type = kind === "number" ? "number" : "text";
    return (
      <input
        ref={ref as never}
        type={type}
        className={cn(baseClasses, className)}
        {...rest}
      />
    );
  }
);
