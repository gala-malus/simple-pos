import { getBrandSlug } from "./brand.js";
export const DEFAULT_STYLING = Object.freeze({
  accentColor: "#f94144",
  backgroundColor: "#ffffff",
  brandName: "Simple POS",
  headerColor: "",
  logoDataUrl: "",
  logoMode: "default",
  textColor: "#1f2937",
  themeId: "classic",
});

/**
 * Quick-apply theme presets. Light canvases only; each preset maps to the
 * house five-colour palette (white canvas, neutral dark text, one accent).
 * `themeId` is "" when the current colours do not match any preset (custom).
 */
export const THEME_PRESETS = Object.freeze([
  Object.freeze({
    id: "classic",
    label: "Classic",
    backgroundColor: "#ffffff",
    textColor: "#1f2937",
    accentColor: "#f94144",
  }),
  Object.freeze({
    id: "blueprint",
    label: "Blueprint",
    backgroundColor: "#ffffff",
    textColor: "#1f2937",
    accentColor: "#277da1",
  }),
  Object.freeze({
    id: "meadow",
    label: "Meadow",
    backgroundColor: "#ffffff",
    textColor: "#1f2937",
    accentColor: "#43aa8b",
  }),
  Object.freeze({
    id: "harvest",
    label: "Harvest",
    backgroundColor: "#ffffff",
    textColor: "#1f2937",
    accentColor: "#b45309",
  }),
]);

const VALID_LOGO_MODES = new Set(["default", "custom", "none"]);
const MAX_LOGO_DATA_URL_LENGTH = 200_000;

export function normalizeHexColor(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return "";
  }
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return "";
}

export function isValidLogoDataUrl(raw) {
  if (typeof raw !== "string") {
    return false;
  }
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.length > MAX_LOGO_DATA_URL_LENGTH) {
    return false;
  }
  return /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(
    trimmed
  );
}

export function getContrastTextColor(hex) {
  const normalized = normalizeHexColor(hex);
  if (normalized === "") {
    return "#ffffff";
  }
  const r = Number.parseInt(normalized.slice(1, 3), 16) / 255;
  const g = Number.parseInt(normalized.slice(3, 5), 16) / 255;
  const b = Number.parseInt(normalized.slice(5, 7), 16) / 255;
  const toLinear = (channel) =>
    channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? "#111827" : "#ffffff";
}

/**
 * Returns true when the canvas colour is visibly tinted or dark (as opposed to
 * white / near-white), so elevated surfaces can lighten cleanly toward white
 * instead of tinting with the text colour.
 */
export function isTintedCanvasColor(hex) {
  const normalized = normalizeHexColor(hex);
  if (normalized === "") {
    return false;
  }
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return r < 245 || g < 245 || b < 245;
}

export function findThemePreset(themeId) {
  return THEME_PRESETS.find((preset) => preset.id === themeId) ?? null;
}

/**
 * Pick the preset that exactly matches the given colours, or "" for custom.
 */
export function matchThemePresetId(styling) {
  const preset = THEME_PRESETS.find(
    (entry) =>
      entry.backgroundColor === styling.backgroundColor &&
      entry.textColor === styling.textColor &&
      entry.accentColor === styling.accentColor
  );
  return preset ? preset.id : "";
}

export function normalizeStyling(input) {
  const source = typeof input === "object" && input !== null ? input : {};
  const backgroundColor =
    normalizeHexColor(source.backgroundColor) ||
    DEFAULT_STYLING.backgroundColor;
  const textColor =
    normalizeHexColor(source.textColor) || DEFAULT_STYLING.textColor;
  // No usable accent → follow the text colour. This keeps legacy styling
  // (v1 records, v1 JSON exports, "accent matches text" setups) looking
  // exactly as before; DEFAULT_STYLING carries an explicit accent so the
  // fresh-install default never falls into this branch.
  const accentColor =
    normalizeHexColor(source.accentColor) || textColor;
  const headerColor = normalizeHexColor(source.headerColor ?? "");
  const rawBrandName =
    typeof source.brandName === "string"
      ? source.brandName.trim().slice(0, 80)
      : "";
  const brandName =
    rawBrandName !== "" ? rawBrandName : DEFAULT_STYLING.brandName;

  const rawLogoDataUrl =
    typeof source.logoDataUrl === "string" &&
    isValidLogoDataUrl(source.logoDataUrl)
      ? source.logoDataUrl.trim()
      : "";

  let logoMode =
    typeof source.logoMode === "string" && VALID_LOGO_MODES.has(source.logoMode)
      ? source.logoMode
      : rawLogoDataUrl !== ""
        ? "custom"
        : DEFAULT_STYLING.logoMode;

  if (logoMode === "custom" && rawLogoDataUrl === "") {
    logoMode = "default";
  }

  // themeId: only valid preset ids survive; anything else (old files, unknown
  // future ids, hand-edited values) falls back to "" = custom colours.
  const rawThemeId =
    typeof source.themeId === "string" ? source.themeId.trim() : "";
  const themeId = findThemePreset(rawThemeId) ? rawThemeId : "";

  return {
    accentColor,
    backgroundColor,
    brandName,
    headerColor,
    logoDataUrl: logoMode === "custom" ? rawLogoDataUrl : "",
    logoMode,
    textColor,
    themeId: themeId === "" ? matchThemePresetId({ accentColor, backgroundColor, textColor }) : themeId,
  };
}

export function buildStylingExportFilename(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${getBrandSlug()}-styling-${String(year)}-${month}-${day}.json`;
}

export function serializeStylingJson(styling) {
  const clean = normalizeStyling(styling);
  return JSON.stringify(
    {
      accentColor: clean.accentColor,
      backgroundColor: clean.backgroundColor,
      brandName: clean.brandName,
      format: "pos-styling",
      headerColor: clean.headerColor,
      logoDataUrl: clean.logoMode === "custom" ? clean.logoDataUrl : "",
      logoMode: clean.logoMode,
      textColor: clean.textColor,
      themeId: clean.themeId,
      version: 2,
    },
    null,
    2
  );
}

export function parseStylingJson(rawText) {
  const trimmed = String(rawText ?? "")
    .replace(/^\uFEFF/, "")
    .trim();
  if (trimmed === "") {
    return { error: "Paste or choose a styling JSON file.", ok: false };
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      error: "Invalid JSON format. Make sure the file is a valid styling JSON.",
      ok: false,
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      error: "Styling JSON must be an object with colour and brand properties.",
      ok: false,
    };
  }

  const hasRecognizedKey =
    "backgroundColor" in parsed ||
    "textColor" in parsed ||
    "accentColor" in parsed ||
    "themeId" in parsed ||
    "headerColor" in parsed ||
    "brandName" in parsed ||
    "logoMode" in parsed ||
    "logoDataUrl" in parsed;

  if (!hasRecognizedKey) {
    return {
      error:
        "No recognized styling fields found (expected backgroundColor, textColor, accentColor, headerColor, brandName, or logoMode).",
      ok: false,
    };
  }

  if (
    parsed.backgroundColor !== undefined &&
    parsed.backgroundColor !== "" &&
    normalizeHexColor(parsed.backgroundColor) === ""
  ) {
    return {
      error: `Invalid backgroundColor "${String(parsed.backgroundColor)}". Use a hex colour like #ffffff.`,
      ok: false,
    };
  }

  if (
    parsed.textColor !== undefined &&
    parsed.textColor !== "" &&
    normalizeHexColor(parsed.textColor) === ""
  ) {
    return {
      error: `Invalid textColor "${String(parsed.textColor)}". Use a hex colour like #1f2937.`,
      ok: false,
    };
  }

  if (
    parsed.accentColor !== undefined &&
    parsed.accentColor !== "" &&
    normalizeHexColor(parsed.accentColor) === ""
  ) {
    return {
      error: `Invalid accentColor "${String(parsed.accentColor)}". Use a hex colour like #f94144.`,
      ok: false,
    };
  }

  if (
    parsed.headerColor !== undefined &&
    parsed.headerColor !== "" &&
    normalizeHexColor(parsed.headerColor) === ""
  ) {
    return {
      error: `Invalid headerColor "${String(parsed.headerColor)}". Use a hex colour or leave empty for automatic.`,
      ok: false,
    };
  }

  if (
    parsed.logoMode !== undefined &&
    !VALID_LOGO_MODES.has(String(parsed.logoMode))
  ) {
    return {
      error: `Invalid logoMode "${String(parsed.logoMode)}". Expected "default", "custom", or "none".`,
      ok: false,
    };
  }

  if (
    parsed.logoDataUrl !== undefined &&
    parsed.logoDataUrl !== "" &&
    !isValidLogoDataUrl(parsed.logoDataUrl)
  ) {
    return {
      error:
        "Invalid logoDataUrl. Must be a base64 image data URL under 200 KB.",
      ok: false,
    };
  }

  return {
    ok: true,
    styling: normalizeStyling(parsed),
  };
}
