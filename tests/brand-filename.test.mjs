import assert from "node:assert/strict";
import test from "node:test";

import { buildExportFilename, buildMenuExportFilename } from "../src/pos-core.js";
import { buildStylingExportFilename } from "../src/styling-core.js";
import { getBrandSlug, slugifyBrandName } from "../src/brand.js";

const DATE = new Date("2026-12-19T12:00:00");

function withBrand(brandName, fn) {
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(key) {
      if (key !== "pos-collection:styling") return null;
      return JSON.stringify([{ id: "brand", value: { brandName } }]);
    },
  };
  try {
    fn();
  } finally {
    if (prev === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = prev;
    }
  }
}

test("slugifyBrandName produces filename-safe slugs", () => {
  assert.equal(slugifyBrandName("Kowloon Café"), "kowloon-cafe");
  assert.equal(slugifyBrandName("  Matcha & Tea House! "), "matcha-tea-house");
  assert.equal(slugifyBrandName(""), "");
  assert.equal(slugifyBrandName(null), "");
});

test("getBrandSlug falls back to pos when no styling record", () => {
  const prev = globalThis.localStorage;
  delete globalThis.localStorage;
  try {
    assert.equal(getBrandSlug(), "pos");
  } finally {
    if (prev !== undefined) globalThis.localStorage = prev;
  }
});

test("export filenames are prefixed with the store name", () => {
  withBrand("Kowloon Cafe", () => {
    assert.equal(getBrandSlug(), "kowloon-cafe");
    assert.equal(buildExportFilename(DATE), "kowloon-cafe-sales-2026-12-19.csv");
    assert.equal(buildMenuExportFilename(DATE), "kowloon-cafe-menu-2026-12-19.csv");
    assert.equal(buildStylingExportFilename(DATE), "kowloon-cafe-styling-2026-12-19.json");
  });
});

test("export filenames keep pos prefix when brand is unset", () => {
  const prev = globalThis.localStorage;
  delete globalThis.localStorage;
  try {
    assert.equal(buildExportFilename(DATE), "pos-sales-2026-12-19.csv");
    assert.equal(buildMenuExportFilename(DATE), "pos-menu-2026-12-19.csv");
    assert.equal(buildStylingExportFilename(DATE), "pos-styling-2026-12-19.json");
  } finally {
    if (prev !== undefined) globalThis.localStorage = prev;
  }
});
