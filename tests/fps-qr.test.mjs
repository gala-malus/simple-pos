import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildFpsQrPayload,
  crc16Ccitt,
  parseFpsIdentifier,
} from "../src/fps-qr.js";

describe("Hong Kong FPS EMVCo QR payload", () => {
  it("computes standard CRC-16/CCITT-FALSE checksum", () => {
    assert.equal(crc16Ccitt("123456789"), "29B1");
  });

  it("parses numeric FPS IDs, HK mobile numbers, and emails cleanly", () => {
    assert.deepEqual(parseFpsIdentifier("1234567"), {
      displayLabel: "FPS ID",
      kind: "fps_id",
      ok: true,
      tag: "02",
      value: "1234567",
    });

    assert.deepEqual(parseFpsIdentifier("123456789"), {
      displayLabel: "FPS ID",
      kind: "fps_id",
      ok: true,
      tag: "02",
      value: "123456789",
    });

    assert.deepEqual(parseFpsIdentifier("9123 4567"), {
      displayLabel: "HK Mobile",
      kind: "mobile",
      ok: true,
      tag: "03",
      value: "+852-91234567",
    });

    assert.deepEqual(parseFpsIdentifier("+852-61234567"), {
      displayLabel: "HK Mobile",
      kind: "mobile",
      ok: true,
      tag: "03",
      value: "+852-61234567",
    });

    assert.deepEqual(parseFpsIdentifier("Pay@Cideworks.com"), {
      displayLabel: "Email",
      kind: "email",
      ok: true,
      tag: "04",
      value: "pay@cideworks.com",
    });

    assert.equal(parseFpsIdentifier("").ok, false);
    assert.equal(parseFpsIdentifier("123").ok, false);
  });

  it("builds a valid HKMA Common QR Code (FPS EMVCo MPM) payload with amount and CRC", () => {
    const payload = buildFpsQrPayload({ amount: 17.5, fpsId: "123456789" });
    assert.ok(payload.startsWith("000201010212"));
    assert.ok(payload.includes("26290012hk.com.hkicl0209123456789"));
    assert.ok(payload.includes("520400005303344"));
    assert.ok(payload.includes("540517.50"));
    assert.ok(payload.includes("5802HK5902NA6002HK"));

    // Verify trailing CRC-16 tag 63 matches recomputed checksum
    const bodyWithCrcHeader = payload.slice(0, -4);
    const trailingCrc = payload.slice(-4);
    assert.ok(bodyWithCrcHeader.endsWith("6304"));
    assert.equal(trailingCrc, crc16Ccitt(bodyWithCrcHeader));
  });

  it("builds static QR when amount is 0 and encodes mobile & email proxies", () => {
    const staticPayload = buildFpsQrPayload({
      amount: 0,
      fpsId: "pay@cideworks.com",
    });
    assert.ok(staticPayload.startsWith("000201010211"));
    assert.ok(staticPayload.includes("0417pay@cideworks.com"));
    assert.equal(staticPayload.includes("540"), false);
  });
});
