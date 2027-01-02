import { Button } from "@goodwork/ui/components/button";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import { Eye, Printer, QrCode } from "lucide-react";

import type { Sale } from "../pos-core.js";
import { formatMoney } from "../pos-logic";

export interface SaleDetailDialogProps {
  sale: Sale | null;
  currency: string;
  onClose: () => void;
  onPrint: (sale: Sale) => void;
  onShowPaymentCode: (sale: Sale) => void;
}

function formatParts(createdAt: string) {
  const d = createdAt ? new Date(createdAt) : new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

export function SaleDetailDialog({
  sale,
  currency,
  onClose,
  onPrint,
  onShowPaymentCode,
}: SaleDetailDialogProps) {
  return (
    <Overlay
      mode="dialog"
      open={sale !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={
        sale
          ? `Sale #${String(sale.orderNumber)}`
          : "Sale details"
      }
      description={
        sale
          ? `Recorded ${(() => {
              const p = formatParts(sale.createdAt);
              return `${p.date} ${p.time}`;
            })()} · Cashier: ${sale.cashier || "—"}`
          : ""
      }
      body={
        sale ? (
          <Stack gap={4}>
            <Stack
              gap={2}
              pad={3}
              className="border-border-muted bg-raised rounded-lg border"
            >
              {sale.items.length > 0 ? (
                sale.items.map((line) => (
                  <Row
                    key={line.lineKey}
                    justify="between"
                    align="start"
                    gap={3}
                  >
                    <Stack gap={0} className="min-w-0">
                      <Text as="span" size="sm" weight="medium">
                        {line.qty}× {line.name}
                      </Text>
                      {line.optionDescription ? (
                        <Text as="span" size="xs" tone="muted">
                          {line.optionDescription}
                        </Text>
                      ) : null}
                    </Stack>
                    <Text
                      as="span"
                      size="sm"
                      font="mono"
                      weight="medium"
                      className="shrink-0"
                    >
                      {formatMoney(line.price * line.qty, currency)}
                    </Text>
                  </Row>
                ))
              ) : (
                <Text as="span" size="sm" tone="muted">
                  {sale.itemsSummary || "No item details recorded for this sale."}
                </Text>
              )}
            </Stack>
            {sale.subtotal != null &&
            (sale.discountPercent ?? 0) > 0 ? (
              <Row justify="between" align="center" gap={3}>
                <Text size="sm" tone="muted">
                  Discount ({String(sale.discountPercent)}%)
                </Text>
                <Text size="sm" font="mono" tone="muted">
                  −{formatMoney((sale.subtotal * (sale.discountPercent ?? 0)) / 100, currency)}
                </Text>
              </Row>
            ) : null}
            {(sale.couponAmount ?? 0) > 0 ? (
              <Row justify="between" align="center" gap={3}>
                <Text size="sm" tone="muted">
                  Coupon
                </Text>
                <Text size="sm" font="mono" tone="muted">
                  −{formatMoney(sale.couponAmount ?? 0, currency)}
                </Text>
              </Row>
            ) : null}
            {sale.notes ? (
              <Text size="xs" tone="muted">
                Notes: {sale.notes}
              </Text>
            ) : null}
            <Row justify="between" align="center" gap={3}>
              <Text size="sm" weight="semibold">
                Total ({sale.itemCount}{" "}
                {sale.itemCount === 1 ? "item" : "items"})
              </Text>
              <Text size="base" font="mono" weight="semibold">
                {formatMoney(sale.total, currency)}
              </Text>
            </Row>
          </Stack>
        ) : null
      }
      actions={
        sale ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<QrCode className="size-4" />}
              onClick={() => onShowPaymentCode(sale)}
            >
              Payment code
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Printer className="size-4" />}
              onClick={() => onPrint(sale)}
            >
              Print receipt
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              icon={<Eye className="size-4" />}
              onClick={onClose}
            >
              Done
            </Button>
          </div>
        ) : null
      }
    />
  );
}
