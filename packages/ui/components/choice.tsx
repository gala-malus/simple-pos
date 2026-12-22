import { useRef } from "react";
import type { KeyboardEvent } from "react";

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
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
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
    };
    return (
      <div
        role="tablist"
        aria-label={typeof label === "string" ? label : undefined}
        data-slot="tabs-list"
        className={`inline-flex items-center gap-1 ${className}`.trim()}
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
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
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
        className={`${inline ? "flex flex-row gap-4" : "flex flex-col gap-2"} ${className}`.trim()}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={`inline-flex items-center gap-2 text-sm ${option.disabled ? "opacity-50" : ""}`}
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
      className={`w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-ring disabled:opacity-50 ${className}`.trim()}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
