import type { ReactNode } from "react";

type ChoiceOption = { value: string; label: string };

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
  className = "",
  ...rest
}: ChoiceProps) {
  if (presentation === "tabs") {
    return (
      <div
        role="tablist"
        data-slot="tabs-list"
        className={`inline-flex items-center ${className}`.trim()}
        {...rest}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              data-slot="tabs-trigger"
              data-active={active || undefined}
              disabled={disabled}
              aria-selected={active}
              onClick={() => {
                if (!active) onValueChange?.(option.value);
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer disabled:opacity-50"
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
      <div role="radiogroup" className={`flex flex-col gap-2 ${className}`.trim()} {...rest}>
        {options.map((option) => (
          <label key={option.value} className="inline-flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={rest.name as string | undefined}
              checked={option.value === value}
              disabled={disabled}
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
      disabled={disabled}
      value={value ?? ""}
      onChange={(event) => onValueChange?.(event.target.value)}
      className={`w-full rounded-md border border-(--input) bg-(--card) px-3 py-2 text-sm outline-none focus:border-(--ring) disabled:opacity-50 ${className}`.trim()}
      {...rest}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
