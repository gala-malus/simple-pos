import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { cn } from "../cn";

type ChoiceOption = { value: string; label: string; disabled?: boolean };

type ChoiceProps = {
  options?: readonly ChoiceOption[];
  value?: string | null;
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
  className,
}: ChoiceProps) {
  if (presentation === "tabs") {
    const refs = useRef<(HTMLButtonElement | null)[]>([]);
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
      const enabled = options.filter((o) => !o.disabled);
      if (enabled.length === 0) return;
      const current = enabled.findIndex((o) => o.value === value);
      let next = -1;
      if (event.key === "ArrowRight") next = (current + 1) % enabled.length;
      else if (event.key === "ArrowLeft")
        next = (current - 1 + enabled.length) % enabled.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = enabled.length - 1;
      if (next >= 0) {
        event.preventDefault();
        const target = enabled[next];
        onValueChange?.(target.value);
        const origIdx = options.findIndex((o) => o.value === target.value);
        refs.current[origIdx]?.focus();
      }
    };
    return (
      <div
        data-slot="choice"
        className={cn(
          "min-w-0",
          inline ? "flex flex-wrap gap-1" : "relative",
          className
        )}
      >
        <div
          role="tablist"
          aria-label={typeof label === "string" ? label : undefined}
          data-slot="tabs-list"
          className="inline-flex min-h-8 w-fit items-center justify-center gap-0.5 rounded-lg bg-muted p-[3px] text-muted-foreground pointer-coarse:h-auto"
        >
          {options.map((option, i) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="tab"
                data-slot="tabs-trigger"
                data-active={active ? "" : undefined}
                disabled={disabled || option.disabled}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  if (!active) onValueChange?.(option.value);
                }}
                onKeyDown={onKeyDown}
                className={cn(
                  "relative inline-flex h-[26px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,border-color,box-shadow] outline-none",
                  "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  "data-[active]:bg-raised data-[active]:text-foreground data-[active]:shadow-chip",
                  "disabled:pointer-events-none disabled:opacity-50 pointer-coarse:min-h-11"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  if (presentation === "radio") {
    return (
      <div
        role="radiogroup"
        aria-label={typeof label === "string" ? label : undefined}
        className={cn(
          inline ? "flex flex-row flex-wrap gap-4" : "flex flex-col gap-2",
          className
        )}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-11",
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
        "h-8 w-full rounded-lg border border-input bg-raised px-2.5 py-1 text-sm text-foreground outline-none transition-[color,background-color,border-color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring-subtle disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:text-base",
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
