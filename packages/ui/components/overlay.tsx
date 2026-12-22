import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "../cn";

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
  className,
  children,
}: OverlayProps) {
  const [internalOpen, setInternalOpen] = useState(open);
  useEffect(() => setInternalOpen(open), [open]);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);

  const isPopover = mode === "popover";
  const visible = isPopover ? internalOpen : open;

  useEffect(() => {
    if (!isPopover || !visible) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        (!triggerRef.current || !triggerRef.current.contains(target))
      ) {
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

  useEffect(() => {
    if (isPopover || !visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange?.(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isPopover, visible, onOpenChange]);

  const triggerNode = trigger ? (
    <span
      ref={triggerRef}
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
            data-slot="overlay"
            className={cn(
              "absolute right-0 top-full z-50 mt-1.5 flex max-h-[70dvh] w-72 flex-col gap-2.5 overflow-y-auto rounded-lg bg-popover p-3 text-sm text-popover-foreground shadow-popover ring-1 ring-border-muted backdrop-blur-[8px]",
              className
            )}
          >
            {title ? <div className="font-medium leading-snug">{title}</div> : null}
            {description ? (
              <div className="text-xs text-muted-foreground">{description}</div>
            ) : null}
            <div>{children ?? body}</div>
            {actions ? <div className="pt-1">{actions}</div> : null}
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
        data-slot="overlay"
        className={cn(
          "relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl bg-popover text-sm text-popover-foreground shadow-overlay ring-[0.5px] ring-border outline-none sm:max-w-sm",
          className
        )}
      >
        <div className="shrink-0 px-4 pt-4 pr-10">
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange?.(false)}
            className="absolute right-2 top-2 inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            ×
          </button>
          {title ? (
            <h2 className="text-base font-medium leading-snug">{title}</h2>
          ) : null}
          {description ? (
            <div className="mt-1.5 text-sm text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
          {body ?? children}
        </div>

        {actions ? (
          <div className="shrink-0 flex flex-col-reverse gap-2 border-t border-border-muted bg-muted/50 px-4 py-3 sm:flex-row sm:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
