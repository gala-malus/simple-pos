import type { ReactNode } from "react";

type NoticeProps = {
  tone?: "info" | "error" | "warning" | "success";
  layout?: "inline" | "block" | "empty";
  title?: ReactNode;
  body?: ReactNode;
  children?: ReactNode;
} & Record<string, unknown>;

const TONES: Record<string, CSSStyleDeclarationLike> = {
  info: { background: "var(--secondary)", color: "var(--foreground)" },
  error: { background: "#fee2e2", color: "#991b1b" },
  warning: { background: "#fef3c7", color: "#92400e" },
  success: { background: "#dcfce7", color: "#166534" },
};
type CSSStyleDeclarationLike = Record<string, string>;

export function Notice({
  tone = "info",
  layout = "inline",
  title,
  body,
  children,
  ...rest
}: NoticeProps) {
  const style = TONES[tone] ?? TONES.info;
  if (layout === "empty") {
    return (
      <div
        className="rounded-lg border border-dashed border-(--border) p-6 text-center text-left"
        style={{ color: "var(--muted-foreground)" }}
        {...rest}
      >
        {title ? <div className="font-medium">{title}</div> : null}
        {body ? <div className="mt-1 text-sm">{body}</div> : null}
        {children}
      </div>
    );
  }
  const classes =
    layout === "inline"
      ? "inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm"
      : "rounded-md px-3 py-2.5 text-sm";
  return (
    <div className={classes} style={style} {...rest}>
      {title ? <div className="font-medium">{title}</div> : null}
      {body ? <div className="mt-1">{body}</div> : null}
      {children}
    </div>
  );
}
