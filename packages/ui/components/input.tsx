import { forwardRef } from "react";

type InputProps = {
  kind?: "text" | "number" | "checkbox" | "toggle" | "textarea";
  label?: string;
} & Record<string, unknown>;

const baseClasses =
  "w-full rounded-md border border-(--input) bg-(--card) px-3 py-2 text-sm outline-none focus:border-(--ring)";

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  function Input({ kind = "text", ...rest }: InputProps, ref) {
    if (kind === "textarea") {
      return <textarea ref={ref as never} className={`${baseClasses} min-h-20`} {...rest} />;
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
          onClick={() => onCheckedChange?.(!(checked === true))}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            checked ? "bg-(--primary)" : "bg-gray-300"
          }`}
          {...others}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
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
          className="size-4 accent-(--primary)"
          {...others}
        />
      );
    }
    const type = kind === "number" ? "number" : "text";
    return <input ref={ref as never} type={type} className={baseClasses} {...rest} />;
  }
);
