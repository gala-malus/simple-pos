export type LogoMode = "default" | "custom" | "none";

export interface StylingSettings {
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  themeId: string;
  headerColor: string;
  brandName: string;
  logoMode: LogoMode;
  logoDataUrl: string;
}

export interface ThemePreset {
  id: string;
  label: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
}

export type StylingJsonParseResult =
  | { ok: true; styling: StylingSettings }
  | { ok: false; error: string };

export const DEFAULT_STYLING: Readonly<StylingSettings>;
export const THEME_PRESETS: ReadonlyArray<ThemePreset>;

export function normalizeHexColor(raw: string): string;
export function isValidLogoDataUrl(raw: unknown): boolean;
export function getContrastTextColor(hex: string): "#ffffff" | "#111827";
export function isTintedCanvasColor(hex: string): boolean;
export function findThemePreset(themeId: string): ThemePreset | null;
export function matchThemePresetId(styling: StylingSettings): string;
export function normalizeStyling(input: unknown): StylingSettings;
export function buildStylingExportFilename(now?: Date): string;
export function serializeStylingJson(styling: StylingSettings): string;
export function parseStylingJson(rawText: string): StylingJsonParseResult;
