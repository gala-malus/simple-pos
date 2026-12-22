import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { cn } from "../cn";

type ChoiceOption = { value: string; label: string; disabled?: boolean };

type ChoiceProps = {
  options?: ChoiceOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  presentation?: "select" | "tabs" | "radio";
  inline?: boolean;
  label?: string;
  className?: string;
} & Record<string, unknown>;

export function Choice({
  options = [],
  value,
  onValueChange,
  disabled = false,
  presentation = "select",
  inline = false,
  label,
  className = "",
}: ChoiceProps) {
  if (presentation === "tabs") {
    const refs = useRef<(HTMLButtonElement | null)[]>([]);
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, position: number) => {
      const enabled = options.filter((o) => !o.disabled);
      const current = enabled.findIndex((o) => o.value === value);
      let next = -1;
      if (event.key === "ArrowRight") next = (current + 1) % enabled.length;
      else if (event.key === "ArrowLeft")
        next = (current - 1 + enabled.length) % enabled.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = enabled.length - 1;
      if (next >= 0) {
        event.preventDefault();
        onValueChange?.(enabled[next].value);
        refs.current[next]?.focus();
      }
      void position;
    };
    return (
      <div
        role="tablist"
        aria-label={typeof label === "string" ? label : undefined}
        data-slot="tabs-list"
        className={cn("inline-flex items-center", className)}
      >
        {options.map((option, i) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="tab"
              data-slot="tabs-trigger"
              data-active={active || undefined}
              disabled={disabled || option.disabled}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                if (!active) onValueChange?.(option.value);
              }}
              onKeyDown={(event) => onKeyDown(event, i)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium outline-none disabled:opacity-50"
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );
  }
  if (presentation === "radio") {
    return (
      <div
        role="radiogroup"
        aria-label={typeof label === "string" ? label : undefined}
        className={cn(inline ? "flex flex-row gap-4" : "flex flex-col gap-2", className)}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "inline-flex items-center gap-2 text-sm",
              option.disabled && "opacity-50"
            )}
          >
            <input
              type="radio"
              checked={option.value === value}
              disabled={disabled || option.disabled}
              onChange={() => onValueChange?.(option.value)}
              className="size-4 accent-(--primary)"
            />
            {option.label}
          </label>
        ))}
      </div>
    );
  }
  return (
    <select
      aria-label={typeof label === "string" ? label : undefined}
      disabled={disabled}
      value={value ?? ""}
      onChange={(event) => onValueChange?.(event.target.value)}
      className={cn(
        "h-8 w-full rounded-lg bg-raised px-2.5 py-1 text-sm text-foreground outline-none border border-input focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring-subtle disabled:opacity-50 pointer-coarse:min-h-11",
        className
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
