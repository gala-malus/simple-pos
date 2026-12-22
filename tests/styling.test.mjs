import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatCurrencyAmount,
  normalizeCurrencyCode,
} from "../src/pos-core.js";
import {
  DEFAULT_STYLING,
  buildStylingExportFilename,
  getContrastTextColor,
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
  });

  it("round-trips full styling JSON including custom header and logo", () => {
    const sampleLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const custom = {
      backgroundColor: "#fef3c7",
      brandName: "Matcha Pop-Up",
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
    assert.deepEqual(parsed.styling, custom);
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

    assert.equal(parseStylingJson("").ok, false);
    assert.equal(parseStylingJson("{not json").ok, false);
    assert.equal(parseStylingJson("[]").ok, false);
    assert.equal(parseStylingJson('{"foo":"bar"}').ok, false);
    assert.equal(parseStylingJson('{"backgroundColor":"red"}').ok, false);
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
