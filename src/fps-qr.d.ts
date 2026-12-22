export type FpsIdentifierParseResult =
  | {
      ok: true;
      kind: "fps_id" | "mobile" | "email";
      tag: "02" | "03" | "04";
      value: string;
      displayLabel: string;
    }
  | {
      ok: false;
      error: string;
    };

export function crc16Ccitt(payload: string): string;
export function parseFpsIdentifier(raw: string): FpsIdentifierParseResult;
export function buildFpsQrPayload(options: {
  fpsId: string;
  amount: number;
  currencyCode?: string;
}): string;
