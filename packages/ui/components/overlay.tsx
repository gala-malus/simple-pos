import { useEffect } from "react";
import type { ReactNode } from "react";

type OverlayProps = {
  mode?: "dialog" | "panel";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: ReactNode;
  description?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
} & Record<string, unknown>;

export function Overlay({
  mode = "dialog",
  open = false,
  onOpenChange,
  title,
  description,
  body,
  actions,
  children,
  ...rest
}: OverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange?.(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChange?.(false);
      }}
      {...rest}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-auto rounded-xl bg-(--card) p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
      >
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {description ? (
          <div className="mt-1 text-sm" style={{ color: "var(--muted-foreground)" }}>
            {description}
          </div>
        ) : null}
        <div className="mt-4">{body ?? children}</div>
        {actions ? (
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-(--border-muted) pt-4">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
