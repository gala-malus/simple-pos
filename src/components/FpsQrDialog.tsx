import { Button } from "@goodwork/ui/components/button";
import { FormActions } from "@goodwork/ui/components/form";
import { Notice } from "@goodwork/ui/components/notice";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import { useMemo } from "react";

import { buildFpsQrPayload, parseFpsIdentifier } from "../fps-qr.js";
import { formatMoney } from "../pos-logic";
import type { PaymentSettings } from "../pos-logic";
import { encodeQr } from "../qr-encoder.js";

interface FpsQrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paymentSettings: PaymentSettings;
  currency: string;
  amount: number;
  itemCount: number;
  orderNumber?: number;
  deviceTag?: string;
  canCompleteSale?: boolean;
  submitting?: boolean;
  onCompleteSale?: () => void;
  onOpenSettings?: () => void;
}

export function FpsQrDialog({
  open,
  onOpenChange,
  paymentSettings,
  currency,
  amount,
  itemCount,
  orderNumber,
  deviceTag,
  canCompleteSale = false,
  submitting = false,
  onCompleteSale,
  onOpenSettings,
}: FpsQrDialogProps) {
  const parsedFps =
    paymentSettings.fpsEnabled && paymentSettings.fpsId.trim() !== ""
      ? parseFpsIdentifier(paymentSettings.fpsId)
      : null;
  const fpsQrAvailable = parsedFps !== null && parsedFps.ok;
  const fpsCurrencyCode = currency === "CNY" ? "156" : "344";
  const fpsAmountLabel =
    currency === "CNY"
      ? formatMoney(amount, "CNY")
      : formatMoney(amount, "HKD");

  const fpsQrResult = useMemo(() => {
    if (!open || !fpsQrAvailable) {
      return null;
    }
    try {
      const payload = buildFpsQrPayload({
        amount,
        currencyCode: fpsCurrencyCode,
        fpsId: paymentSettings.fpsId,
      });
      const matrix = encodeQr(payload, { border: 2, ecc: "M" });
      const commands: string[] = [];
      for (let y = 0; y < matrix.size; y += 1) {
        const row = matrix.data[y];
        if (!row) {
          continue;
        }
        for (let x = 0; x < matrix.size; x += 1) {
          if (row[x]) {
            commands.push(`M${String(x)} ${String(y)}h1v1h-1z`);
          }
        }
      }
      return {
        error: null,
        pathData: commands.join(""),
        payload,
        size: matrix.size,
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Could not generate the FPS QR code.",
        pathData: "",
        payload: "",
        size: 0,
      };
    }
  }, [open, fpsQrAvailable, amount, fpsCurrencyCode, paymentSettings.fpsId]);

  const title =
    orderNumber !== undefined
      ? `FPS QR Code · Sale #${deviceTag ? `${deviceTag}-${orderNumber}` : String(orderNumber)}`
      : "FPS QR Code";

  return (
    <Overlay
      mode="dialog"
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        fpsQrAvailable
          ? "Scan with any Hong Kong FPS banking or e-wallet app to pay."
          : "Enable FPS QR Code and enter your FPS ID in Settings to generate a payment QR code."
      }
      body={
        fpsQrAvailable ? (
          <Stack gap={4} align="center">
            {fpsQrResult?.error ? (
              <Notice tone="error" layout="inline">
                {fpsQrResult.error}
              </Notice>
            ) : fpsQrResult && fpsQrResult.size > 0 ? (
              <div className="border-border-muted rounded-xl border bg-white p-4">
                <svg
                  role="img"
                  aria-label={`FPS QR code for ${fpsAmountLabel}`}
                  viewBox={`0 0 ${String(fpsQrResult.size)} ${String(fpsQrResult.size)}`}
                  shapeRendering="crispEdges"
                  className="block size-64"
                >
                  <rect
                    width={fpsQrResult.size}
                    height={fpsQrResult.size}
                    fill="#ffffff"
                  />
                  <path d={fpsQrResult.pathData} fill="#000000" />
                </svg>
              </div>
            ) : null}

            <Stack gap={1} align="center">
              <Text size="display" font="mono" weight="semibold">
                {fpsAmountLabel}
              </Text>
              {parsedFps && parsedFps.ok ? (
                <Text size="xs" tone="muted" font="mono">
                  {parsedFps.displayLabel}: {parsedFps.value} · {itemCount}{" "}
                  {itemCount === 1 ? "unit" : "units"}
                </Text>
              ) : null}
            </Stack>
          </Stack>
        ) : (
          <Stack gap={3}>
            <Notice tone="info" layout="inline">
              Amount for this order: {formatMoney(amount, currency)} (
              {itemCount} {itemCount === 1 ? "unit" : "units"}). Turn on FPS QR
              Code in Settings to show a scannable payment code here.
            </Notice>
          </Stack>
        )
      }
      actions={
        <FormActions justify="end" gap={2}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {!fpsQrAvailable && onOpenSettings ? (
            <Button
              type="button"
              variant="accent"
              onClick={() => {
                onOpenChange(false);
                onOpenSettings();
              }}
            >
              Open Settings
            </Button>
          ) : null}
          {fpsQrAvailable && onCompleteSale ? (
            <Button
              type="button"
              variant="accent"
              disabled={!canCompleteSale || submitting}
              onClick={() => {
                onOpenChange(false);
                onCompleteSale();
              }}
            >
              Complete sale
            </Button>
          ) : null}
        </FormActions>
      }
    />
  );
}
