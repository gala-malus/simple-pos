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
      className={fit ? "flex min-h-dvh flex-col" : "flex min-h-dvh flex-col"}
      {...rest}
    >
      {header ? (
        <header
          className="sticky top-0 z-20 border-b border-(--border-muted) bg-(--header-bg, var(--card))"
          style={{ background: "var(--pos-header-bg, var(--card))" }}
        >
          <div className="px-3 py-2">{header}</div>
        </header>
      ) : null}
      <main
        className={[
          "flex-1",
          bodyLayout.scroll ? "overflow-auto" : "overflow-visible",
          bodyLayout.padded ? "p-4" : "",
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
