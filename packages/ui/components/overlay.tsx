import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type OverlayProps = {
  mode?: "dialog" | "popover";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: ReactNode;
  description?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  trigger?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function Overlay({
  mode = "dialog",
  open = false,
  onOpenChange,
  title,
  description,
  body,
  actions,
  trigger,
  className = "",
  children,
}: OverlayProps) {
  const [internalOpen, setInternalOpen] = useState(open);
  useEffect(() => setInternalOpen(open), [open]);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isPopover = mode === "popover";
  const visible = isPopover ? internalOpen : open;

  // Click-outside + Escape for popovers.
  useEffect(() => {
    if (!isPopover || !visible) return;
    const onDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setInternalOpen(false);
        onOpenChange?.(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInternalOpen(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isPopover, visible, onOpenChange]);

  // Dialog mode: Escape closes.
  useEffect(() => {
    if (isPopover || !visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange?.(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPopover, visible, onOpenChange]);

  const triggerNode = trigger ? (
    <span
      onClick={() => {
        const next = !visible;
        setInternalOpen(next);
        onOpenChange?.(next);
      }}
      className="inline-flex cursor-pointer"
    >
      {trigger}
    </span>
  ) : null;

  if (isPopover) {
    return (
      <span className="relative inline-flex">
        {triggerNode}
        {visible ? (
          <div
            ref={popoverRef}
            className={`absolute right-0 top-full z-50 mt-2 max-h-[70dvh] w-64 overflow-auto rounded-lg border border-border-muted bg-card p-4 shadow-lg ${className}`.trim()}
          >
            {title ? <div className="mb-2 font-medium">{title}</div> : null}
            {description ? (
              <div className="mb-2 text-xs" style={{ color: "var(--muted-foreground)" }}>
                {description}
              </div>
            ) : null}
            <div>{children ?? body}</div>
          </div>
        ) : null}
      </span>
    );
  }

  if (!visible) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChange?.(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[90dvh] w-full max-w-lg overflow-auto rounded-xl bg-card p-5 shadow-xl ${className}`.trim()}
      >
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {description ? (
          <div className="mt-1 text-sm" style={{ color: "var(--muted-foreground)" }}>
            {description}
          </div>
        ) : null}
        <div className="mt-4">{body ?? children}</div>
        {actions ? (
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border-muted pt-4">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
