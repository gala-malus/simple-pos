import type { ReactNode } from "react";
import { cn } from "../cn";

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
  size?: "xs" | "icon-xs" | "icon-sm" | "sm" | "default" | "md" | "lg";
  type?: "button" | "submit" | "reset";
  onClick?: (event: unknown) => void;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
};

const VARIANTS: Record<string, string> = {
  accent:
    "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed border border-transparent",
  outline:
    "border border-border bg-raised hover:bg-secondary text-foreground",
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
  xs: "h-6 px-2 rounded-md text-xs",
  sm: "h-7 px-2.5 rounded-md text-[0.8rem]",
  default: "h-8 px-2.5 rounded-lg",
  md: "h-8 px-2.5 rounded-lg",
  lg: "h-9 px-4 rounded-lg text-sm",
  "icon-sm": "size-7 rounded-md justify-center",
  "icon-xs": "size-6 rounded-md justify-center",
};

export function Button({
  variant = "default",
  size = "default",
  type = "button",
  onClick,
  disabled = false,
  icon,
  className,
  children,
  ...rest
}: ButtonProps) {
  const iconOnly = children == null && icon != null;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-colors select-none",
        "active:translate-y-px",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        "disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        VARIANTS[variant] ?? VARIANTS.default,
        SIZES[size] ?? SIZES.default,
        className
      )}
      {...rest}
    >
      {icon ? <span className="inline-flex shrink-0 items-center">{icon}</span> : null}
      {children}
    </button>
  );
}
