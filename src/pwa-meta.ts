// Syncs PWA home-screen identity (name, icon, theme color) with shop styling settings.
import type { StylingSettings } from "./pos-logic";

const DEFAULT_NAME = "Simple POS";
const DEFAULT_SHORT = "POS";
const DEFAULT_COLOR = "#b3e5fc";
const DEFAULT_ICON = "./icon.svg";

let manifestUrl: string | null = null;

function upsertMeta(selector: string, attr: string, value: string): void {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    const name = selector.match(/\[name="([^"]+)"\]/)?.[1];
    if (name) el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}

function upsertLink(rel: string, href: string, extra?: Record<string, string>): void {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v);
  }
}

export function syncPwaIdentity(styling: StylingSettings): void {
  const name = (styling.brandName || "").trim() || DEFAULT_NAME;
  const shortName = name === DEFAULT_NAME ? DEFAULT_SHORT : name;
  const icon = styling.logoMode === "custom" && styling.logoDataUrl ? styling.logoDataUrl : DEFAULT_ICON;
  const themeColor = (styling.headerColor || styling.backgroundColor || DEFAULT_COLOR).trim() || DEFAULT_COLOR;
  const backgroundColor = (styling.backgroundColor || DEFAULT_COLOR).trim() || DEFAULT_COLOR;

  document.title = name;
  upsertMeta('meta[name="theme-color"]', "content", themeColor);
  upsertMeta('meta[name="apple-mobile-web-app-title"]', "content", name);
  upsertMeta('meta[name="apple-mobile-web-app-capable"]', "content", "yes");
  upsertLink("apple-touch-icon", icon);
  upsertLink("icon", icon, icon === DEFAULT_ICON ? { type: "image/svg+xml" } : undefined);

  // Runtime-generated manifest so installed/home-screen apps pick up
  // the configured shop name and logo instead of the static defaults.
  const manifest = {
    name,
    short_name: shortName,
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: backgroundColor,
    theme_color: themeColor,
    icons: [
      {
        src: icon,
        sizes: "any",
        type: icon === DEFAULT_ICON ? "image/svg+xml" : "image/png",
        purpose: "any",
      },
    ],
  };
  const json = JSON.stringify(manifest);
  const blob = new Blob([json], { type: "application/manifest+json" });
  const nextUrl = URL.createObjectURL(blob);
  upsertLink("manifest", nextUrl);
  if (manifestUrl) {
    URL.revokeObjectURL(manifestUrl);
  }
  manifestUrl = nextUrl;
}
