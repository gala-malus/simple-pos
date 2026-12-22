type ChoiceProps = {
  options?: Array<{ value: string; label: string }>;
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
} & Record<string, unknown>;

export function Choice({
  options = [],
  value,
  onValueChange,
  disabled = false,
  className = "",
  ...rest
}: ChoiceProps) {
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
