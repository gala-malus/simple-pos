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
} & Record<string, unknown>;

export function AppFrame({
  layout,
  header,
  body,
  children,
  ...rest
}: AppFrameProps) {
  const bodyLayout = layout?.body ?? { padded: true, scroll: true };
  const fit = layout?.fit ?? false;
  return (
    <div
      data-slot="app-frame"
      data-slot="app-frame"
      className="flex min-h-dvh flex-col"
      {...rest}
    >
      {header ? (
        <header
          data-slot="app-frame-header"
          className="sticky top-0 z-20 border-b border-(--border-muted)"
          style={{ background: "var(--pos-header-bg, var(--card))" }}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-3">{header}</div>
        </header>
      ) : null}
      <main
        className={[
          "flex-1",
          bodyLayout.scroll ? "overflow-auto" : "overflow-visible",
          "p-4 sm:p-5",
          bodyLayout.center ? "mx-auto w-full max-w-5xl" : "w-full",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {body ?? children}
      </main>
    </div>
  );
}
