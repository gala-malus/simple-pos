import type { ReactNode } from "react";
import { cn } from "../cn";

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
  info: "bg-info-surface text-info-foreground",
  error: "bg-danger-surface text-danger-foreground",
  warning: "bg-warning-surface text-warning-foreground",
  success: "bg-success-surface text-success-foreground",
};

export function Notice({
  tone = "status",
  layout = "inline",
  title,
  body,
  actions,
  connection,
  className,
  children,
}: NoticeProps) {
  if (layout === "connection") {
    if (connection === "connected") return null;
    return (
      <span
        className="inline-flex items-center rounded-full bg-warning-surface px-2.5 py-0.5 text-xs font-medium text-warning-foreground"
        role="status"
      >
        {connection === "connecting" ? "Connecting…" : "Offline"}
      </span>
    );
  }

  if (layout === "empty") {
    return (
      <div
        data-slot="notice"
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-muted p-6 text-center",
          className
        )}
        {...(tone === "error" ? { role: "alert" } : { "aria-live": "polite" })}
      >
        {title ? <div className="font-medium text-foreground">{title}</div> : null}
        {body ? <div className="text-sm text-muted-foreground">{body}</div> : null}
        {children}
        {actions ? (
          <div className="mt-1 flex flex-wrap justify-center gap-2">{actions}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-slot="notice"
      className={cn(
        layout === "inline"
          ? "inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm"
          : "rounded-lg px-3 py-2.5 text-sm",
        TONES[tone] ?? TONES.status,
        className
      )}
      {...(tone === "error" ? { role: "alert" } : { "aria-live": "polite" })}
    >
      {title ? <div className="font-medium">{title}</div> : null}
      {body ? <div className="mt-1">{body}</div> : null}
      {children}
      {actions ? <div className="mt-2 flex gap-2">{actions}</div> : null}
    </div>
  );
}
