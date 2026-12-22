export interface QrEncodeResult {
  version: number;
  size: number;
  data: boolean[][];
}

export function encodeQr(
  text: string,
  options?: { ecc?: "L" | "M" | "Q" | "H"; border?: number }
): QrEncodeResult;
