import type { ReactNode } from "react";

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
        <header data-slot="app-frame-header" className="sticky top-0 z-20">
          <div className="mx-auto w-full max-w-6xl px-4">{header}</div>
        </header>
      ) : null}
      <main
        className={[
          "flex-1",
          bodyLayout.scroll ? "overflow-auto" : "overflow-visible",
          bodyLayout.padded ? "p-4 sm:p-5" : "px-0 py-0",
          bodyLayout.center ? "mx-auto w-full max-w-6xl" : "w-full",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {body ?? children}
      </main>
    </div>
  );
}
