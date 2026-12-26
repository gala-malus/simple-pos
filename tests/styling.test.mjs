import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatCurrencyAmount,
  normalizeCurrencyCode,
} from "../src/pos-core.js";
import {
  DEFAULT_STYLING,
  THEME_PRESETS,
  buildStylingExportFilename,
  findThemePreset,
  getContrastTextColor,
  isTintedCanvasColor,
  matchThemePresetId,
  normalizeHexColor,
  normalizeStyling,
  parseStylingJson,
  serializeStylingJson,
} from "../src/styling-core.js";

describe("POS styling customization and JSON import/export", () => {
  it("normalizes hex colours and selects readable contrast text", () => {
    assert.equal(normalizeHexColor("#B3E5FC"), "#b3e5fc");
    assert.equal(normalizeHexColor("c2121f"), "#c2121f");
    assert.equal(normalizeHexColor("#abc"), "#aabbcc");
    assert.equal(normalizeHexColor("invalid"), "");
    assert.equal(normalizeHexColor(""), "");

    assert.equal(getContrastTextColor("#c2121f"), "#ffffff");
    assert.equal(getContrastTextColor("#111827"), "#ffffff");
    assert.equal(getContrastTextColor("#fef08a"), "#111827");
    assert.equal(getContrastTextColor("#ffffff"), "#111827");

    assert.equal(isTintedCanvasColor("#ffffff"), false);
    assert.equal(isTintedCanvasColor("#fafafa"), false);
    assert.equal(isTintedCanvasColor("#b3e5fc"), true);
    assert.equal(isTintedCanvasColor("#fef3c7"), true);
    assert.equal(isTintedCanvasColor("#111827"), true);
    assert.equal(isTintedCanvasColor(""), false);
  });

  it("defaults to the house palette: white canvas, neutral text, red accent", () => {
    assert.equal(DEFAULT_STYLING.backgroundColor, "#ffffff");
    assert.equal(DEFAULT_STYLING.textColor, "#1f2937");
    assert.equal(DEFAULT_STYLING.accentColor, "#f94144");
    assert.equal(DEFAULT_STYLING.themeId, "classic");
    // Round-tripping the default keeps it intact (still the classic preset).
    assert.deepEqual(normalizeStyling(DEFAULT_STYLING), DEFAULT_STYLING);
    assert.equal(matchThemePresetId(DEFAULT_STYLING), "classic");
  });

  it("offers quick-theme presets that survive normalization", () => {
    assert.ok(THEME_PRESETS.length >= 4);
    for (const preset of THEME_PRESETS) {
      const styled = normalizeStyling({ ...preset });
      assert.equal(styled.themeId, preset.id);
      assert.equal(styled.backgroundColor, preset.backgroundColor);
      assert.equal(styled.textColor, preset.textColor);
      assert.equal(styled.accentColor, preset.accentColor);
    }
    assert.equal(findThemePreset("classic").label, "Classic");
    assert.equal(findThemePreset("nope"), null);
  });

  it("falls back to the text colour when no accent is given (legacy styling)", () => {
    const legacy = normalizeStyling({
      backgroundColor: "#b3e5fc",
      textColor: "#c2121f",
    });
    assert.equal(legacy.accentColor, "#c2121f");
    assert.equal(legacy.themeId, "");
    // A hand-edited or unknown theme id degrades to custom, not an error.
    assert.equal(normalizeStyling({ themeId: "bogus" }).themeId, "");
  });

  it("round-trips full styling JSON including custom header and logo", () => {
    const sampleLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const custom = {
      backgroundColor: "#fef3c7",
      brandName: "Corner Cafe",
      headerColor: "#fde68a",
      logoDataUrl: sampleLogo,
      logoMode: "custom",
      textColor: "#78350f",
    };

    assert.equal(
      buildStylingExportFilename(new Date(2026, 11, 19)),
      "pos-styling-2026-12-19.json"
    );

    const exported = serializeStylingJson(custom);
    const parsed = parseStylingJson(`\uFEFF${exported}`);
    assert.equal(parsed.ok, true);
    // accentColor follows textColor and themeId resolves to "" for custom.
    assert.deepEqual(parsed.styling, {
      ...custom,
      accentColor: "#78350f",
      themeId: "",
    });
  });

  it("round-trips an accent colour and theme id through styling JSON v2", () => {
    const themed = serializeStylingJson({
      ...DEFAULT_STYLING,
      logoDataUrl: "",
    });
    const exported = JSON.parse(themed);
    assert.equal(exported.version, 2);
    assert.equal(exported.accentColor, "#f94144");
    assert.equal(exported.themeId, "classic");

    const parsed = parseStylingJson(themed);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.styling.accentColor, "#f94144");
    assert.equal(parsed.styling.themeId, "classic");
  });

  it("accepts partial styling JSON and rejects invalid payloads cleanly", () => {
    const partial = parseStylingJson(
      JSON.stringify({
        backgroundColor: "#e0f2fe",
        brandName: "Blue Cafe",
        logoMode: "none",
        textColor: "#0c4a6e",
      })
    );
    assert.equal(partial.ok, true);
    assert.equal(partial.styling.backgroundColor, "#e0f2fe");
    assert.equal(partial.styling.textColor, "#0c4a6e");
    assert.equal(partial.styling.headerColor, "");
    assert.equal(partial.styling.logoMode, "none");
    assert.equal(partial.styling.accentColor, "#0c4a6e");

    assert.equal(parseStylingJson("").ok, false);
    assert.equal(parseStylingJson("{not json").ok, false);
    assert.equal(parseStylingJson("[]").ok, false);
    assert.equal(parseStylingJson('{"foo":"bar"}').ok, false);
    assert.equal(parseStylingJson('{"backgroundColor":"red"}').ok, false);
    assert.equal(parseStylingJson('{"accentColor":"red"}').ok, false);
    assert.equal(parseStylingJson('{"logoMode":"bogus"}').ok, false);
    assert.equal(
      parseStylingJson('{"logoDataUrl":"https://example.com/a.png"}').ok,
      false
    );

    // Falls back cleanly when custom mode lacks logo data
    const fallback = normalizeStyling({ logoMode: "custom", logoDataUrl: "" });
    assert.equal(fallback.logoMode, DEFAULT_STYLING.logoMode);
  });

  it("normalizes and formats display currencies including zero-decimal currencies", () => {
    assert.equal(normalizeCurrencyCode("hkd"), "HKD");
    assert.equal(normalizeCurrencyCode("JPY"), "JPY");
    assert.equal(normalizeCurrencyCode("UNKNOWN"), "USD");

    assert.equal(formatCurrencyAmount(17.5, "HKD"), "HK$17.50");
    assert.equal(formatCurrencyAmount(17.5, "USD"), "$17.50");
    assert.equal(formatCurrencyAmount(1200, "JPY"), "¥1,200");
    assert.equal(formatCurrencyAmount(9.9, "EUR"), "€9.90");
    assert.equal(formatCurrencyAmount(-4.5, "GBP"), "-£4.50");
  });
});
