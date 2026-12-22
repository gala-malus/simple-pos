import type { ReactNode } from "react";

type NoticeProps = {
  tone?: "status" | "info" | "error" | "warning" | "success";
  layout?: "inline" | "block" | "empty" | "connection";
  title?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  connection?: string;
  accessRole?: string;
  className?: string;
  children?: ReactNode;
};

const TONES: Record<string, string> = {
  status: "bg-secondary text-secondary-foreground",
  info: "bg-secondary text-secondary-foreground",
  error: "bg-red-100 text-red-800",
  warning: "bg-amber-100 text-amber-800",
  success: "bg-green-100 text-green-800",
};

export function Notice({
  tone = "status",
  layout = "inline",
  title,
  body,
  actions,
  connection,
  className = "",
  children,
}: NoticeProps) {
  // Connection indicator: silent when connected (renders only when offline).
  if (layout === "connection") {
    if (connection === "connected") return null;
    return (
      <span
        className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
        role="status"
      >
        {connection === "connecting" ? "Connecting…" : "Offline"}
      </span>
    );
  }

  const classes =
    layout === "inline"
      ? `inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm ${TONES[tone] ?? TONES.status}`
      : `rounded-md px-3 py-2.5 text-sm ${TONES[tone] ?? TONES.status}`;

  if (layout === "empty") {
    return (
      <div
        className={`rounded-lg border border-dashed border-border-muted p-6 text-center ${className}`.trim()}
        {...(tone === "error" ? { role: "alert" } : { "aria-live": "polite" })}
      >
        {title ? <div className="font-medium">{title}</div> : null}
        {body ? <div className="mt-1 text-sm">{body}</div> : null}
        {children}
        {actions ? (
          <div className="mt-3 flex justify-center gap-2">{actions}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`${classes} ${className}`.trim()}
      {...(tone === "error" ? { role: "alert" } : { "aria-live": "polite" })}
    >
      {title ? <div className="font-medium">{title}</div> : null}
      {body ? <div className="mt-1">{body}</div> : null}
      {children}
      {actions ? <div className="mt-2 flex gap-2">{actions}</div> : null}
    </div>
  );
}
