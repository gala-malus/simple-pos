import type { ReactNode } from "react";

type ButtonProps = {
  variant?: "accent" | "outline" | "ghost" | "secondary" | "destructive" | "row" | "card" | "default";
  size?: "sm" | "md" | "lg" | "xs";
  type?: "button" | "submit" | "reset";
  onClick?: (event: unknown) => void;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

const VARIANTS: Record<string, string> = {
  accent: "text-white border border-transparent",
  outline: "border border-(--border) bg-(--card) hover:bg-(--secondary)",
  ghost: "hover:bg-(--secondary) bg-transparent",
  secondary: "bg-(--secondary) hover:bg-(--secondary-hover)",
  destructive: "bg-red-600 text-white hover:bg-red-700",
  row: "bg-transparent hover:bg-(--secondary) text-left",
  card: "bg-(--card) border border-(--border-muted) hover:bg-(--secondary) text-left",
  default: "bg-(--primary) text-(--primary-foreground) hover:bg-(--primary-hover)",
};
const SIZES: Record<string, string> = {
  xs: "text-xs px-2 py-1",
  sm: "text-sm px-2.5 py-1.5",
  md: "text-sm px-3.5 py-2",
  lg: "text-base px-5 py-2.5",
};

export function Button({
  variant = "default",
  size = "md",
  type = "button",
  onClick,
  disabled = false,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const style =
    variant === "accent" ? { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" } : undefined;
  const classes = [
    "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors",
    "disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
    VARIANTS[variant] ?? VARIANTS.default,
    SIZES[size] ?? SIZES.md,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={classes} style={style} {...rest}>
      {children}
    </button>
  );
}
