import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

// Minimal browser globals the pos-logic import path expects.
globalThis.window = {
  localStorage: {
    _s: new Map(),
    getItem(k) {
      return this._s.has(k) ? this._s.get(k) : null;
    },
    setItem(k, v) {
      this._s.set(k, String(v));
    },
  },
};

const jiti = createJiti(import.meta.url);
const mod = await jiti.import("../src/pos-logic.ts");
const {
  CUSTOM_CURRENCY_CODE,
  DEFAULT_CURRENCY,
  normalizeCustomCurrency,
  normalizeCurrencyCode,
  formatMoney,
  getCurrencyInfo,
  parseRegisterSettings,
  registerCustomCurrency,
} = mod;

test("normalizeCustomCurrency validates code, symbol, decimals", () => {
  assert.deepEqual(
    normalizeCustomCurrency({ code: " points", symbol: " pt", decimals: "0" }),
    { code: "POINTS", decimals: 0, symbol: "pt" }
  );
  assert.equal(normalizeCustomCurrency({ code: "", symbol: "$" }), null);
  assert.equal(
    normalizeCustomCurrency({ code: "TOOLONGCODE", symbol: "$" }),
    null
  );
  assert.equal(normalizeCustomCurrency({ code: "PTS", symbol: "" }), null);
  assert.deepEqual(
    normalizeCustomCurrency({ code: "PTS", symbol: "$", decimals: 9 }),
    { code: "PTS", decimals: 2, symbol: "$" }
  );
  assert.equal(normalizeCustomCurrency("junk"), null);
  assert.equal(normalizeCustomCurrency(null), null);
});

test("custom currency registry: register then format by code", () => {
  assert.deepEqual(
    registerCustomCurrency({ code: "pts", symbol: "pts", decimals: 0 }),
    { code: "PTS", decimals: 0, symbol: "pts" }
  );
  assert.equal(normalizeCurrencyCode("CUSTOM"), "CUSTOM");
  const info = getCurrencyInfo("CUSTOM");
  assert.equal(info.code, "CUSTOM");
  assert.equal(info.customCode, "PTS");
  assert.equal(info.symbol, "pts");
  assert.equal(info.decimals, 0);
  assert.equal(formatMoney(1234.56, "CUSTOM"), "pts1,235");
  assert.equal(
    formatMoney(12.5, "CUSTOM", { code: "CRD", symbol: "C$", decimals: 2 }),
    "C$12.50"
  );
});

test("custom currency with no registered definition falls back to USD", () => {
  registerCustomCurrency(null);
  const info = getCurrencyInfo("CUSTOM");
  assert.equal(info.code, DEFAULT_CURRENCY);
  assert.equal(formatMoney(10, "CUSTOM"), "$10.00");
});

test("NZD is a supported currency with NZ$ symbol", () => {
  const nzd = mod.SUPPORTED_CURRENCIES.find((c) => c.code === "NZD");
  assert.ok(nzd, "NZD entry missing");
  assert.equal(nzd.symbol, "NZ$");
  assert.equal(nzd.decimals, 2);
  assert.equal(normalizeCurrencyCode("nzd"), "NZD");
  assert.equal(formatMoney(12.5, "NZD"), "NZ$12.50");
});

test("parseRegisterSettings carries custom currency only for CUSTOM code", () => {
  const custom = { code: "PTS", decimals: 0, symbol: "pts" };
  const parsedCustom = parseRegisterSettings([
    { id: "payment", value: { currency: "CUSTOM", customCurrency: custom } },
  ]);
  assert.equal(parsedCustom.currency, "CUSTOM");
  assert.deepEqual(parsedCustom.customCurrency, custom);

  const parsedKnown = parseRegisterSettings([
    { id: "payment", value: { currency: "HKD", customCurrency: custom } },
  ]);
  assert.equal(parsedKnown.currency, "HKD");
  assert.equal(parsedKnown.customCurrency, null);

  const parsedInvalid = parseRegisterSettings([
    {
      id: "payment",
      value: { currency: "CUSTOM", customCurrency: { code: "", symbol: "" } },
    },
  ]);
  assert.equal(parsedInvalid.currency, "CUSTOM");
  assert.equal(parsedInvalid.customCurrency, null);

  assert.deepEqual(parseRegisterSettings([]), {
    currency: "USD",
    customCurrency: null,
    hideAllCategory: false,
  });

  assert.equal(CUSTOM_CURRENCY_CODE, "CUSTOM");
});
