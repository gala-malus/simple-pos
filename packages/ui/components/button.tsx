import type { ReactNode } from "react";

type ButtonProps = {
  variant?:
    | "accent"
    | "outline"
    | "ghost"
    | "secondary"
    | "destructive"
    | "row"
    | "card"
    | "default";
  size?: "icon-xs" | "icon-sm" | "sm" | "default" | "md" | "lg";
  type?: "button" | "submit" | "reset";
  onClick?: (event: unknown) => void;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

const VARIANTS: Record<string, string> = {
  accent:
    "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed border border-transparent",
  outline:
    "border border-border bg-card hover:bg-secondary text-foreground",
  ghost: "hover:bg-secondary bg-transparent text-foreground",
  secondary:
    "bg-secondary text-secondary-foreground hover:bg-secondary-hover",
  destructive:
    "bg-destructive text-white hover:bg-destructive-hover border border-transparent",
  row: "bg-transparent hover:bg-secondary text-left w-full",
  card: "bg-card border border-border-muted hover:bg-secondary text-left",
  default:
    "bg-primary text-primary-foreground hover:bg-primary-hover border border-transparent",
};
const SIZES: Record<string, string> = {
  "icon-xs": "size-6 p-0 justify-center",
  "icon-sm": "size-7 p-0 justify-center",
  sm: "text-xs px-2.5 py-1.5",
  default: "text-sm px-3.5 py-2",
  md: "text-sm px-3.5 py-2",
  lg: "text-base px-5 py-2.5",
};

export function Button({
  variant = "default",
  size = "default",
  type = "button",
  onClick,
  disabled = false,
  icon,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const iconOnly = children == null && icon != null;
  const classes = [
    "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors",
    "disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none",
    VARIANTS[variant] ?? VARIANTS.default,
    SIZES[size] ?? SIZES.default,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={classes} {...rest}>
      {icon ? <span className="inline-flex shrink-0 items-center">{icon}</span> : null}
      {children}
    </button>
  );
}
