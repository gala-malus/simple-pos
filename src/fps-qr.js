import { roundMoney } from "./pos-core.js";

const utf8Encoder = new TextEncoder();

function formatTlv(tag, value) {
  const text = String(value);
  const byteLength = utf8Encoder.encode(text).length;
  if (byteLength > 99) {
    throw new Error(`FPS QR field ${tag} exceeds maximum length of 99 bytes.`);
  }
  return `${tag}${String(byteLength).padStart(2, "0")}${text}`;
}

export function crc16Ccitt(payload) {
  const bytes = utf8Encoder.encode(String(payload));
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function parseFpsIdentifier(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return {
      error:
        "Enter a 7–9 digit FPS ID, Hong Kong mobile number, or email address.",
      ok: false,
    };
  }

  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 99) {
      return {
        error: "Enter a valid FPS-registered email address.",
        ok: false,
      };
    }
    return {
      displayLabel: "Email",
      kind: "email",
      ok: true,
      tag: "04",
      value: email,
    };
  }

  const compact = trimmed.replace(/[\s-]/g, "");

  const hkWithPrefix = /^\+?852(\d{8})$/.exec(compact);
  if (hkWithPrefix) {
    const formatted = `+852-${hkWithPrefix[1]}`;
    return {
      displayLabel: "HK Mobile",
      kind: "mobile",
      ok: true,
      tag: "03",
      value: formatted,
    };
  }

  if (/^[456789]\d{7}$/.test(compact)) {
    const formatted = `+852-${compact}`;
    return {
      displayLabel: "HK Mobile",
      kind: "mobile",
      ok: true,
      tag: "03",
      value: formatted,
    };
  }

  if (/^\d{7,10}$/.test(compact)) {
    return {
      displayLabel: "FPS ID",
      kind: "fps_id",
      ok: true,
      tag: "02",
      value: compact,
    };
  }

  return {
    error:
      "Enter a 7–9 digit FPS ID, Hong Kong mobile number, or email address.",
    ok: false,
  };
}

export function buildFpsQrPayload({ fpsId, amount, currencyCode = "344" }) {
  const parsed = parseFpsIdentifier(fpsId);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  const safeAmount =
    typeof amount === "number" && Number.isFinite(amount) && amount > 0
      ? roundMoney(amount)
      : 0;

  const merchantAccountInfo =
    formatTlv("00", "hk.com.hkicl") + formatTlv(parsed.tag, parsed.value);

  const parts = [
    formatTlv("00", "01"), // Payload Format Indicator
    formatTlv("01", safeAmount > 0 ? "12" : "11"), // Dynamic (with amount) or Static
    formatTlv("26", merchantAccountInfo), // HKMA FPS Merchant Account Info
    formatTlv("52", "0000"), // Merchant Category Code
    formatTlv("53", currencyCode), // Transaction Currency (344 = HKD)
  ];

  if (safeAmount > 0) {
    parts.push(formatTlv("54", safeAmount.toFixed(2)));
  }

  parts.push(
    formatTlv("58", "HK"), // Country Code
    formatTlv("59", "NA"), // Merchant Name
    formatTlv("60", "HK") // Merchant City
  );

  const payloadWithoutCrc = `${parts.join("")}6304`;
  const crc = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
