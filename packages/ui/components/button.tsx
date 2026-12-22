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
} & Record<string, unknown>;

const VARIANTS: Record<string, string> = {
  accent:
    "bg-app-accent text-app-accent-foreground hover:bg-app-accent-hover active:bg-app-accent-pressed border border-transparent",
  outline:
    "border border-border bg-raised text-foreground hover:bg-secondary hover:border-ring active:bg-secondary-pressed",
  ghost:
    "bg-transparent text-foreground hover:bg-secondary-hover active:bg-secondary-pressed border border-transparent",
  secondary:
    "bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-pressed border border-transparent",
  destructive:
    "bg-destructive text-destructive-foreground hover:bg-destructive-hover active:bg-destructive-pressed border border-transparent",
  row: "bg-transparent hover:bg-secondary text-left w-full border border-transparent",
  card: "bg-card border border-border-muted hover:bg-secondary text-left",
  default:
    "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed border border-transparent",
};

const SIZES: Record<string, string> = {
  xs: "h-6 gap-1 rounded-md px-2 text-xs",
  sm: "h-7 gap-1 rounded-md px-2.5 text-[0.8rem]",
  default: "h-8 gap-1.5 rounded-lg px-2.5 text-sm",
  md: "h-8 gap-1.5 rounded-lg px-2.5 text-sm",
  lg: "h-9 gap-1.5 rounded-lg px-3.5 text-sm",
  "icon-sm": "size-7 rounded-md p-0 justify-center",
  "icon-xs": "size-6 rounded-md p-0 justify-center",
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
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-slot="button"
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] outline-none select-none",
        "active:translate-y-px",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        "disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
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
