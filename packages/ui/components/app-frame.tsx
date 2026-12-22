import type { ReactNode } from "react";
import { cn } from "../cn";

type AppFrameProps = {
  layout?: {
    aside?: ReactNode | null;
    body?: { center?: boolean; padded?: boolean; scroll?: boolean };
    fit?: boolean;
  };
  header?: ReactNode;
  body?: ReactNode;
  children?: ReactNode;
};

export function AppFrame({ layout, header, body, children }: AppFrameProps) {
  const bodyLayout = layout?.body ?? { center: true, padded: true, scroll: true };
  const fit = layout?.fit ?? false;
  return (
    <div
      data-slot="app-frame"
      className={fit ? "flex h-dvh flex-col overflow-hidden" : "flex min-h-dvh flex-col"}
    >
      {header ? (
        <header
          data-slot="app-frame-header"
          className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-3 px-4 py-3"
        >
          {header}
        </header>
      ) : null}
      <main
        data-slot="app-frame-body"
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          bodyLayout.scroll ? "overflow-y-auto" : "overflow-visible",
          bodyLayout.padded ? "p-4 sm:p-6" : "p-0",
          bodyLayout.center ? "mx-auto w-full max-w-6xl" : "w-full"
        )}
      >
        {body ?? children}
      </main>
    </div>
  );
}
