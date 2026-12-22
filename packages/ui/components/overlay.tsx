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
            className={`absolute right-0 top-full z-50 mt-2 max-h-[70dvh] w-72 overflow-auto rounded-lg bg-popover p-4 shadow-popover ring-1 ring-border-muted backdrop-blur-[8px] ${className}`.trim()}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChange?.(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`relative max-h-[90dvh] w-full max-w-lg overflow-auto rounded-xl bg-popover p-5 shadow-overlay ring-1 ring-border ${className}`.trim()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={() => onOpenChange?.(false)}
          className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          ×
        </button>
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {description ? (
          <div className="mt-1 text-sm" style={{ color: "var(--muted-foreground)" }}>
            {description}
          </div>
        ) : null}
        <div className="mt-4">{body ?? children}</div>
        {actions ? (
          <div className="-mx-5 -mb-5 mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border-muted bg-muted/50 px-5 py-3">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
