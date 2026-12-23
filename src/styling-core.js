import { getBrandSlug } from "./brand.js";
export const DEFAULT_STYLING = Object.freeze({
  backgroundColor: "#b3e5fc",
  brandName: "Simple POS",
  headerColor: "",
  logoDataUrl: "",
  logoMode: "default",
  textColor: "#c2121f",
});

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

export function normalizeStyling(input) {
  const source = typeof input === "object" && input !== null ? input : {};
  const backgroundColor =
    normalizeHexColor(source.backgroundColor) ||
    DEFAULT_STYLING.backgroundColor;
  const textColor =
    normalizeHexColor(source.textColor) || DEFAULT_STYLING.textColor;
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

  return {
    backgroundColor,
    brandName,
    headerColor,
    logoDataUrl: logoMode === "custom" ? rawLogoDataUrl : "",
    logoMode,
    textColor,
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
      backgroundColor: clean.backgroundColor,
      brandName: clean.brandName,
      format: "pos-styling",
      headerColor: clean.headerColor,
      logoDataUrl: clean.logoMode === "custom" ? clean.logoDataUrl : "",
      logoMode: clean.logoMode,
      textColor: clean.textColor,
      version: 1,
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
    "headerColor" in parsed ||
    "brandName" in parsed ||
    "logoMode" in parsed ||
    "logoDataUrl" in parsed;

  if (!hasRecognizedKey) {
    return {
      error:
        "No recognized styling fields found (expected backgroundColor, textColor, headerColor, brandName, or logoMode).",
      ok: false,
    };
  }

  if (
    parsed.backgroundColor !== undefined &&
    parsed.backgroundColor !== "" &&
    normalizeHexColor(parsed.backgroundColor) === ""
  ) {
    return {
      error: `Invalid backgroundColor "${String(parsed.backgroundColor)}". Use a hex colour like #b3e5fc.`,
      ok: false,
    };
  }

  if (
    parsed.textColor !== undefined &&
    parsed.textColor !== "" &&
    normalizeHexColor(parsed.textColor) === ""
  ) {
    return {
      error: `Invalid textColor "${String(parsed.textColor)}". Use a hex colour like #c2121f.`,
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
