import { Button } from "@goodwork/ui/components/button";
import { Choice } from "@goodwork/ui/components/choice";
import { Field } from "@goodwork/ui/components/field";
import { FormActions } from "@goodwork/ui/components/form";
import { Grid } from "@goodwork/ui/components/grid";
import { Input } from "@goodwork/ui/components/input";
import { Item } from "@goodwork/ui/components/item";
import { Notice } from "@goodwork/ui/components/notice";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListPlus,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Trash2,
  Printer
} from "lucide-react";
import { useEffect, useState } from "react";

import { parseFpsIdentifier } from "../fps-qr.js";
import {
  ALL_CATEGORIES,
  UNCATEGORIZED,
  applyOrderAdjustments,
  buildOrderLines,
  calculateItemCount,
  calculateOrderTotal,
  collectCategoryNames,
  filterProductsByCategory,
  formatMoney,
  formatOrderLineLabel,
  formatOrderNumber,
  getEffectiveUnitPrice,
  getOrderLineKey,
  hasActiveOptions,
  parseCouponAmountInput,
  parseDiscountPercentInput,
} from "../pos-logic";
import type {
  Category,
  OrderAdjustments,
  PaymentSettings,
  Product,
  RegisterSettings,
} from "../pos-logic";
import { roundMoney } from "../pos-core.js";
import type { Sale } from "../pos-core.js";
import { FpsQrDialog } from "./FpsQrDialog";
import { OptionColorDot } from "./OptionListEditor";

interface OrderFeedback {
  tone: "success" | "error";
  message: string;
  sale?: Sale;
}

interface OrderPanelProps {
  products: readonly Product[];
  categories: readonly Category[];
  quantities: Readonly<Record<string, number>>;
  paymentSettings: PaymentSettings;
  registerSettings: RegisterSettings;
  canWrite: boolean;
  submitting: boolean;
  feedback: OrderFeedback | null;
  onAddUnit: (productId: string, optionId?: string) => void;
  onSetLineQuantity: (lineKey: string, nextQty: number) => void;
  onClearOrder: () => void;
  onCompleteSale: (adjustments?: OrderAdjustments) => void;
  onPrintReceipt: (sale: Sale) => void;
  onOpenSale: (sale: Sale) => void;
  onOpenEdit: () => void;
  onLoadDemoData?: () => void;
  onOpenSettings: () => void;
}

function useIsCompact(): boolean {
  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia("(max-width: 639px)").matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(max-width: 639px)");
    setIsCompact(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setIsCompact(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  }, []);

  return isCompact;
}

export function OrderPanel({
  products,
  categories,
  quantities,
  paymentSettings,
  registerSettings,
  canWrite,
  submitting,
  feedback,
  onAddUnit,
  onSetLineQuantity,
  onClearOrder,
  onCompleteSale,
  onPrintReceipt,
  onOpenSale,
  onOpenEdit,
  onLoadDemoData,
  onOpenSettings,
}: OrderPanelProps) {
  const { currency, hideAllCategory } = registerSettings;
  const isCompact = useIsCompact();
  const [orderExpanded, setOrderExpanded] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [discountDraft, setDiscountDraft] = useState("");
  const [couponDraft, setCouponDraft] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<string>(ALL_CATEGORIES);
  const [pickerProductId, setPickerProductId] = useState<string | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [fpsQrTarget, setFpsQrTarget] = useState<{
    amount: number;
    itemCount: number;
    orderNumber?: number;
    isCurrentCart: boolean;
  } | null>(null);

  useEffect(() => {
    if (isCompact && feedback?.tone === "success" && feedback.sale) {
      setOrderExpanded(false);
    }
  }, [isCompact, feedback]);

  // Reset checkout extras once a sale is recorded.
  useEffect(() => {
    if (feedback?.tone === "success") {
      setNotesDraft("");
      setDiscountDraft("");
      setCouponDraft("");
      setOptionsOpen(false);
    }
  }, [feedback]);

  useEffect(() => {
    if (!isCompact || !orderExpanded) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOrderExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isCompact, orderExpanded]);

  const categoryNames = collectCategoryNames(categories, products);
  const hasUncategorized = products.some((product) => product.category === "");

  const categoryTabOptions = [
    ...(!hideAllCategory ? [{ label: "All", value: ALL_CATEGORIES }] : []),
    ...categoryNames.map((name) => ({ label: name, value: name })),
    ...(hasUncategorized && categoryNames.length > 0
      ? [{ label: "Uncategorized", value: UNCATEGORIZED }]
      : []),
  ];

  const defaultCategory =
    categoryNames.length === 0
      ? ALL_CATEGORIES
      : (categoryTabOptions[0]?.value ?? ALL_CATEGORIES);
  const availableValues = new Set<string>(
    categoryNames.length === 0
      ? [ALL_CATEGORIES]
      : categoryTabOptions.map((option) => option.value)
  );
  const effectiveCategory = availableValues.has(selectedCategory)
    ? selectedCategory
    : defaultCategory;

  const visibleProducts = filterProductsByCategory(products, effectiveCategory);
  const lines = buildOrderLines(products, quantities);
  const total = calculateOrderTotal(lines);
  const itemCount = calculateItemCount(lines);

  const discountPercent =
    discountDraft.trim() === ""
      ? 0
      : (parseDiscountPercentInput(discountDraft) ?? 0);
  const couponAmount =
    couponDraft.trim() === ""
      ? 0
      : (parseCouponAmountInput(couponDraft) ?? 0);
  const adjustedTotal = applyOrderAdjustments(
    total,
    discountPercent,
    couponAmount
  );
  const discountAmount = roundMoney((total * discountPercent) / 100);
  const couponLine = roundMoney(
    Math.min(couponAmount, Math.max(0, total - discountAmount))
  );
  const completeSale = () =>
    onCompleteSale({
      notes: notesDraft.trim(),
      discountPercent,
      couponAmount,
    });

  const parsedFps =
    paymentSettings.fpsEnabled && paymentSettings.fpsId.trim() !== ""
      ? parseFpsIdentifier(paymentSettings.fpsId)
      : null;
  const fpsQrAvailable = parsedFps !== null && parsedFps.ok;

  const productQtyTotals = new Map<string, number>();
  for (const line of lines) {
    productQtyTotals.set(
      line.productId,
      (productQtyTotals.get(line.productId) ?? 0) + line.qty
    );
  }

  const pickerProduct =
    pickerProductId !== null
      ? (products.find((product) => product.id === pickerProductId) ?? null)
      : null;
  const selectedPickerOption =
    pickerProduct && selectedOptionId !== null
      ? (pickerProduct.options.find((opt) => opt.id === selectedOptionId) ??
        null)
      : null;
  const pickerDisplayPrice = pickerProduct
    ? getEffectiveUnitPrice(pickerProduct.price, selectedPickerOption)
    : 0;

  function handleProductTap(product: Product) {
    if (hasActiveOptions(product)) {
      setPickerProductId(product.id);
      setSelectedOptionId(null);
      return;
    }
    onAddUnit(product.id);
  }

  function handleConfirmOption() {
    if (!pickerProduct || selectedOptionId === null) {
      return;
    }
    onAddUnit(pickerProduct.id, selectedOptionId);
    setPickerProductId(null);
    setSelectedOptionId(null);
  }

  if (products.length === 0) {
    return (
      <Stack pad={4} grow justify="center" align="center">
        <Notice
          layout="empty"
          title="No items to sell yet"
          body="Add items in the Edit panel before ringing up orders."
          actions={
            <Row gap={2}>
              <Button variant="accent" onClick={onOpenEdit}>
                Open Edit items
              </Button>
              {onLoadDemoData ? (
                <Button variant="outline" onClick={onLoadDemoData}>
                  Load demo data
                </Button>
              ) : null}
            </Row>
          }
        />
      </Stack>
    );
  }

  const orderLinesContent =
    lines.length === 0 ? (
      <Stack padY={4} align="center">
        <Text size="sm" tone="muted" textAlign="center">
          Tap an item to add it to this order.
        </Text>
      </Stack>
    ) : (
      <Stack
        as="ul"
        gap={0}
        aria-label="Order line items"
        className="divide-border-muted divide-y"
      >
        {lines.map((line) => {
          const lineKey = getOrderLineKey(line);
          const fullLabel = formatOrderLineLabel(line);
          const lineSubtotal = formatMoney(line.price * line.qty, currency);
          const unitPrice = formatMoney(line.price, currency);
          return (
            <li key={lineKey} className="py-1.5">
              <Row
                justify="between"
                align="center"
                gap={2}
                wrap={false}
                className="w-full"
              >
                <Stack gap={0} className="min-w-0 flex-1 overflow-hidden">
                <Text
                  as="span"
                  size="sm"
                  weight="medium"
                  truncate
                  title={line.name}
                  className="block w-full"
                >
                  {line.name}
                </Text>
                <Row gap={1} align="center" wrap={false} className="min-w-0">
                  {line.optionDescription ? (
                    <>
                      <OptionColorDot color={line.optionColor} size="xs" />
                      <Text
                        as="span"
                        size="xs"
                        tone="muted"
                        truncate
                        title={line.optionDescription}
                        className="min-w-0"
                      >
                        {line.optionDescription}
                      </Text>
                      <Text
                        as="span"
                        size="xs"
                        tone="subtle"
                        className="shrink-0"
                      >
                        ·
                      </Text>
                    </>
                  ) : null}
                  <Text
                    as="span"
                    size="xs"
                    font="mono"
                    tone="muted"
                    className="shrink-0"
                  >
                    {line.qty > 1
                      ? `${lineSubtotal} (@${unitPrice})`
                      : lineSubtotal}
                  </Text>
                </Row>
              </Stack>

              <Row gap={1} align="center" wrap={false} className="shrink-0">
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!canWrite || submitting}
                  aria-label={`Decrease ${fullLabel}`}
                  onClick={() => onSetLineQuantity(lineKey, line.qty - 1)}
                  icon={<Minus className="size-3.5" />}
                />
                <Text
                  as="span"
                  size="sm"
                  font="mono"
                  weight="medium"
                  textAlign="center"
                  className="min-w-5"
                  live
                >
                  {line.qty}
                </Text>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!canWrite || submitting}
                  aria-label={`Increase ${fullLabel}`}
                  onClick={() => onSetLineQuantity(lineKey, line.qty + 1)}
                  icon={<Plus className="size-3.5" />}
                />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={!canWrite || submitting}
                    aria-label={`Remove ${fullLabel} from order`}
                    onClick={() => onSetLineQuantity(lineKey, 0)}
                    icon={<Trash2 className="size-3.5" />}
                  />
                </Row>
              </Row>
            </li>
          );
        })}
      </Stack>
    );

  const orderActionButtons = (
    <FormActions justify="end" gap={2} className="flex-wrap">
      <Button
        variant="ghost"
        size={isCompact ? "sm" : "default"}
        disabled={lines.length === 0 || submitting}
        onClick={() => {
          setNotesDraft("");
          setDiscountDraft("");
          setCouponDraft("");
          setOptionsOpen(false);
          onClearOrder();
        }}
      >
        Clear
      </Button>
      {fpsQrAvailable ? (
        <Button
          variant="outline"
          size={isCompact ? "sm" : "default"}
          disabled={lines.length === 0 || adjustedTotal <= 0 || submitting}
          onClick={() =>
            setFpsQrTarget({
              amount: adjustedTotal,
              isCurrentCart: true,
              itemCount,
            })
          }
          icon={<QrCode className="size-4" />}
        >
          FPS QR Code
        </Button>
      ) : null}
      <Button
        variant="accent"
        size={isCompact ? "sm" : "default"}
        disabled={!canWrite || lines.length === 0 || submitting}
        onClick={completeSale}
        icon={
          submitting ? (
            <Progress kind="spinner" size="sm" label="Recording sale" />
          ) : undefined
        }
      >
        {submitting ? "Recording…" : "Complete sale"}
      </Button>
    </FormActions>
  );

  const orderOptionsSection = (
    <Stack gap={2}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="justify-start"
        aria-expanded={optionsOpen}
        aria-controls="order-extra-options"
        disabled={lines.length === 0 || submitting}
        icon={
          optionsOpen ? (
            <ChevronUp className="size-4" />
          ) : (
            <ListPlus className="size-4" />
          )
        }
        onClick={() => setOptionsOpen((open) => !open)}
      >
        {optionsOpen ? "Hide extra options" : "Notes & discounts"}
        {(notesDraft.trim() !== "" ||
          discountPercent > 0 ||
          couponAmount > 0) &&
        !optionsOpen ? (
          <Progress kind="badge" variant="secondary" size="sm">
            Active
          </Progress>
        ) : null}
      </Button>

      {optionsOpen ? (
        <Stack
          id="order-extra-options"
          gap={3}
          className="border-border-muted bg-card/60 rounded-lg border p-3"
        >
          <Field
            label="Notes"
            hint="Optional — printed on the receipt."
            control={(field) => (
              <Input
                {...field}
                kind="text"
                placeholder="e.g. No sugar, deliver at 5pm"
                value={notesDraft}
                disabled={!canWrite || submitting}
                onChange={(event) => setNotesDraft(event.target.value)}
              />
            )}
          />
          <Grid cols={{ base: 1, sm: 2 }} gap={3}>
            <Field
              label="Discount %"
              hint="Percentage off the whole cart (0–100)."
              control={(field) => (
                <Input
                  {...field}
                  kind="text"
                  inputMode="decimal"
                  placeholder="e.g. 10"
                  value={discountDraft}
                  disabled={!canWrite || submitting}
                  onChange={(event) => setDiscountDraft(event.target.value)}
                />
              )}
            />
            <Field
              label="Coupon amount"
              hint="Fixed amount off the whole cart."
              control={(field) => (
                <Input
                  {...field}
                  kind="text"
                  inputMode="decimal"
                  placeholder="e.g. 5.00"
                  value={couponDraft}
                  disabled={!canWrite || submitting}
                  onChange={(event) => setCouponDraft(event.target.value)}
                />
              )}
            />
          </Grid>
        </Stack>
      ) : null}
    </Stack>
  );

  const orderSummaryFooter = (
    <Stack gap={3} className="border-border-muted border-t pt-3">
      {orderOptionsSection}

      {discountPercent > 0 || couponAmount > 0 ? (
        <>
          <Row justify="between" align="baseline">
            <Text size="sm" tone="muted" weight="medium">
              Subtotal
            </Text>
            <Text size="sm" font="mono" tone="muted" live>
              {formatMoney(total, currency)}
            </Text>
          </Row>
          {discountPercent > 0 ? (
            <Row justify="between" align="baseline">
              <Text size="sm" tone="muted" weight="medium">
                Discount ({String(discountPercent)}%)
              </Text>
              <Text size="sm" font="mono" tone="muted" live>
                −{formatMoney(discountAmount, currency)}
              </Text>
            </Row>
          ) : null}
          {couponAmount > 0 ? (
            <Row justify="between" align="baseline">
              <Text size="sm" tone="muted" weight="medium">
                Coupon
              </Text>
              <Text size="sm" font="mono" tone="muted" live>
                −{formatMoney(couponLine, currency)}
              </Text>
            </Row>
          ) : null}
        </>
      ) : null}

      <Row justify="between" align="baseline">
        <Text size="sm" tone="muted" weight="medium">
          Total
        </Text>
        <Text size="display" font="mono" weight="semibold" live>
          {formatMoney(adjustedTotal, currency)}
        </Text>
      </Row>

      {orderActionButtons}

      {feedback ? (
        feedback.tone === "success" && feedback.sale ? (
          <div
            role="button"
            tabIndex={0}
            className="border-app-accent-border bg-card flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 gap-y-2 rounded-xl px-3 py-2 text-left shadow-sm transition-colors hover:bg-accent/50"
            onClick={() => {
              const completed = feedback.sale;
              if (!completed) {
                return;
              }
              onOpenSale(completed);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                const completed = feedback.sale;
                if (completed) {
                  onOpenSale(completed);
                }
              }
            }}
          >
            <Text as="span" size="xs" weight="medium" className="min-w-0">
              {feedback.message}
            </Text>
            <Row gap={1} align="center" wrap={false} className="shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-app-accent"
                aria-label={`Print receipt for sale #${formatOrderNumber(feedback.sale)}`}
                title="Print receipt"
                onClick={(event: unknown) => {
                  (event as { stopPropagation: () => void }).stopPropagation();
                  const completed = feedback.sale;
                  if (!completed) {
                    return;
                  }
                  onPrintReceipt(completed);
                }}
                icon={<Printer className="size-4" />}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-app-accent"
                aria-label={`Show payment code for sale #${formatOrderNumber(feedback.sale)}`}
                title="Payment code"
                onClick={(event: unknown) => {
                  (event as { stopPropagation: () => void }).stopPropagation();
                  const completed = feedback.sale;
                  if (!completed) {
                    return;
                  }
                  setFpsQrTarget({
                    amount: completed.total,
                    isCurrentCart: false,
                    itemCount: completed.itemCount,
                    orderNumber: completed.orderNumber,
                  });
                }}
                icon={<QrCode className="size-4" />}
              />
            </Row>
          </div>
        ) : (
          <Notice tone={feedback.tone} layout="inline">
            {feedback.message}
          </Notice>
        )
      ) : null}
    </Stack>
  );

  return (
    <Stack pad={4} gap={4} grow>
      <Grid cols={{ base: 1, sm: 2 }} gap={4} className="items-start">
        <Stack as="section" gap={3} aria-label="Items to sell">
          <Row justify="between" align="center">
            <Text as="h2" size="base" weight="semibold">
              Items
            </Text>
            <Text size="xs" tone="muted" font="mono">
              {visibleProducts.length}{" "}
              {visibleProducts.length === 1 ? "item" : "items"}
            </Text>
          </Row>

          {categoryNames.length > 0 ? (
            <Choice
              inline
              presentation="tabs"
              label="Filter items by category"
              className="gap-0 [&_[data-slot=tabs-content]]:hidden [&_[data-slot=tabs-list]]:h-auto [&_[data-slot=tabs-list]]:flex-wrap [&_[data-slot=tabs-list]]:justify-start"
              options={categoryTabOptions}
              value={effectiveCategory}
              onValueChange={(next) => {
                setSelectedCategory(next ?? defaultCategory);
              }}
            />
          ) : null}

          {visibleProducts.length === 0 ? (
            <Notice
              layout="empty"
              title="No items in this category"
              body={
                hideAllCategory
                  ? "Pick another category or assign items to this category in Edit items."
                  : "Switch back to all items or assign items to this category in Edit items."
              }
              actions={
                hideAllCategory ? (
                  <Button variant="outline" onClick={onOpenEdit}>
                    Open Edit items
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => setSelectedCategory(ALL_CATEGORIES)}
                  >
                    Show all items
                  </Button>
                )
              }
            />
          ) : (
            <Grid
              as="ul"
              cols={{ base: 2, sm: 2 }}
              gap={2}
              aria-label="Sellable items"
            >
              {visibleProducts.map((product) => {
                const qty = productQtyTotals.get(product.id) ?? 0;
                const activeOpts = hasActiveOptions(product);
                const swatchColors = activeOpts
                  ? product.options
                      .map((opt) => opt.color)
                      .filter((hex) => hex !== "")
                      .slice(0, 4)
                  : [];
                return (
                  <Item
                    as="li"
                    key={product.id}
                    variant="card"
                    className={
                      qty > 0
                        ? "border-app-accent-border bg-app-accent-surface p-0"
                        : "p-0"
                    }
                  >
                    <Button
                      variant="ghost"
                      className="h-auto min-h-20 w-full flex-col items-start justify-between gap-2 rounded-lg p-3 text-left whitespace-normal"
                      disabled={!canWrite || submitting}
                      onClick={() => handleProductTap(product)}
                    >
                      <Row
                        justify="between"
                        align="start"
                        className="w-full"
                        wrap={false}
                      >
                        <Stack gap={0}>
                          <Text
                            as="span"
                            size="sm"
                            weight="medium"
                            className="line-clamp-2 break-words"
                          >
                            {product.name}
                          </Text>
                          {effectiveCategory === ALL_CATEGORIES &&
                          product.category !== "" ? (
                            <Text as="span" size="xs" tone="subtle" truncate>
                              {product.category}
                            </Text>
                          ) : null}
                        </Stack>
                        {qty > 0 ? (
                          <Progress
                            kind="badge"
                            size="sm"
                            className="bg-app-accent text-app-accent-foreground font-mono font-semibold"
                          >
                            {qty}
                          </Progress>
                        ) : null}
                      </Row>

                      <Row
                        justify="between"
                        align="center"
                        gap={1.5}
                        wrap
                        className="w-full"
                      >
                        <Text
                          as="span"
                          size="sm"
                          font="mono"
                          tone="muted"
                          className="shrink-0 whitespace-nowrap"
                        >
                          {formatMoney(product.price, currency)}
                        </Text>
                        {activeOpts ? (
                          <Row
                            gap={1}
                            align="center"
                            wrap={false}
                            className="shrink-0"
                          >
                            {swatchColors.map((hex, swatchIndex) => (
                              <OptionColorDot
                                key={`${hex}-${String(swatchIndex)}`}
                                color={hex}
                                size="xs"
                              />
                            ))}
                            <Text
                              as="span"
                              size="xs"
                              tone="subtle"
                              className="whitespace-nowrap"
                            >
                              {product.options.length}{" "}
                              {product.options.length === 1 ? "opt" : "opts"}
                            </Text>
                          </Row>
                        ) : null}
                      </Row>
                    </Button>
                  </Item>
                );
              })}
            </Grid>
          )}

          {isCompact ? (
            <Stack aria-hidden="true" className="h-36 shrink-0" />
          ) : null}
        </Stack>

        {!isCompact ? (
          <Stack
            as="section"
            gap={3}
            pad={4}
            aria-label="Current order"
            className="border-border-muted bg-muted/40 rounded-xl border"
          >
            <Row justify="between" align="center">
              <Row gap={2} align="center">
                <Receipt
                  className="text-muted-foreground size-4"
                  aria-hidden="true"
                />
                <Text as="h2" size="base" weight="semibold">
                  Current order
                </Text>
              </Row>
              <Text size="xs" tone="muted" font="mono" live>
                {itemCount} {itemCount === 1 ? "unit" : "units"}
              </Text>
            </Row>

            {orderLinesContent}
            {orderSummaryFooter}
          </Stack>
        ) : null}
      </Grid>

      {isCompact ? (
        <>
          {orderExpanded ? (
            <Button
              type="button"
              variant="ghost"
              aria-label="Collapse current order"
              className="bg-muted/70 hover:bg-muted/70 fixed inset-0 z-20 h-full w-full rounded-none p-0 backdrop-blur-xs"
              onClick={() => setOrderExpanded(false)}
            />
          ) : null}

          <Stack
            as="section"
            gap={2}
            aria-label="Current order"
            className={
              orderExpanded
                ? "fixed inset-x-2 bottom-2 z-30"
                : "fixed inset-x-3 bottom-3 z-30"
            }
          >
            {!orderExpanded && feedback ? (
              feedback.tone === "success" && feedback.sale ? (
                <div
                  role="button"
                  tabIndex={0}
                  className="border-app-accent-border bg-card flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 gap-y-2 rounded-xl px-3 py-2.5 text-left shadow-md transition-colors hover:bg-accent/50"
                  onClick={() => {
                    const completed = feedback.sale;
                    if (!completed) {
                      return;
                    }
                    onOpenSale(completed);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      const completed = feedback.sale;
                      if (completed) {
                        onOpenSale(completed);
                      }
                    }
                  }}
                >
                  <Text as="span" size="xs" weight="medium" className="min-w-0">
                    {feedback.message}
                  </Text>
                  <Row gap={1} align="center" className="shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-app-accent"
                      aria-label={`Print receipt for sale #${formatOrderNumber(feedback.sale)}`}
                      title="Print receipt"
                      onClick={(event: unknown) => {
                        (event as { stopPropagation: () => void }).stopPropagation();
                        const completed = feedback.sale;
                        if (!completed) {
                          return;
                        }
                        onPrintReceipt(completed);
                      }}
                      icon={<Printer className="size-4" />}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-app-accent"
                      aria-label={`Show payment code for sale #${formatOrderNumber(feedback.sale)}`}
                      title="Payment code"
                      onClick={(event: unknown) => {
                        (event as { stopPropagation: () => void }).stopPropagation();
                        const completed = feedback.sale;
                        if (!completed) {
                          return;
                        }
                        setFpsQrTarget({
                          amount: completed.total,
                          isCurrentCart: false,
                          itemCount: completed.itemCount,
                          orderNumber: completed.orderNumber,
                        });
                      }}
                      icon={<QrCode className="size-4" />}
                    />
                  </Row>
                </div>
              ) : (
                <Notice tone={feedback.tone} layout="inline">
                  {feedback.message}
                </Notice>
              )
            ) : null}

            <Stack
              gap={0}
              style={orderExpanded ? { maxHeight: "92vh" } : undefined}
              className={
                orderExpanded
                  ? "border-app-accent-border bg-card flex flex-col overflow-hidden rounded-xl border shadow-xl"
                  : "border-app-accent-border bg-card overflow-hidden rounded-xl border shadow-lg"
              }
            >
              <Button
                type="button"
                variant="ghost"
                aria-expanded={orderExpanded}
                aria-controls="compact-current-order-details"
                className={
                  orderExpanded
                    ? "h-auto min-h-12 w-full justify-between rounded-none px-3 py-2 text-left"
                    : "h-auto min-h-14 w-full justify-between rounded-none px-4 py-3 text-left"
                }
                onClick={() => setOrderExpanded((open) => !open)}
              >
                <Row gap={2} align="center" wrap={false}>
                  <Receipt
                    className="text-muted-foreground size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <Text as="span" size="sm" weight="semibold">
                    Current order
                  </Text>
                  <Progress
                    kind="badge"
                    variant={itemCount > 0 ? "default" : "secondary"}
                    size="sm"
                    className={
                      itemCount > 0
                        ? "bg-app-accent text-app-accent-foreground font-mono font-semibold"
                        : "font-mono"
                    }
                  >
                    {itemCount} {itemCount === 1 ? "item" : "items"}
                  </Progress>
                </Row>

                <Row gap={2} align="center" wrap={false}>
                  <Text as="span" size="base" font="mono" weight="semibold" live>
                    {formatMoney(adjustedTotal, currency)}
                  </Text>
                  {orderExpanded ? (
                    <ChevronDown
                      className="text-muted-foreground size-4 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronUp
                      className="text-muted-foreground size-4 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </Row>
              </Button>

              {orderExpanded ? (
                <Stack
                  id="compact-current-order-details"
                  gap={0}
                  className="border-border-muted min-h-0 flex-1 border-t"
                >
                  <Stack
                    gap={0}
                    className="min-h-0 flex-1 overflow-y-auto px-3 py-1"
                  >
                    {orderLinesContent}
                  </Stack>
                  <Stack
                    gap={2}
                    className="border-border-muted border-t px-3 py-2.5"
                  >
                    {orderOptionsSection}
                    <Row justify="between" align="baseline">
                      <Text size="sm" tone="muted" weight="medium">
                        Total
                      </Text>
                      <Text size="base" font="mono" weight="semibold" live>
                        {formatMoney(adjustedTotal, currency)}
                      </Text>
                    </Row>
                    {orderActionButtons}
                    {feedback ? (
                      <Notice tone={feedback.tone} layout="inline">
                        {feedback.message}
                      </Notice>
                    ) : null}
                  </Stack>
                </Stack>
              ) : null}
            </Stack>
          </Stack>
        </>
      ) : null}

      <Overlay
        mode="dialog"
        open={pickerProduct !== null && hasActiveOptions(pickerProduct)}
        onOpenChange={(open) => {
          if (!open) {
            setPickerProductId(null);
            setSelectedOptionId(null);
          }
        }}
        className="flex flex-col overflow-hidden"
        title={pickerProduct ? pickerProduct.name : "Select option"}
        description={
          pickerProduct
            ? `Choose one option before adding to cart · ${formatMoney(pickerDisplayPrice, currency)}`
            : "Choose one option before adding to cart."
        }
        body={
          pickerProduct ? (
            <Stack
              gap={2}
              role="radiogroup"
              aria-label={`Options for ${pickerProduct.name}`}
              className="min-h-0 flex-1 overflow-y-auto pr-1"
            >
              {pickerProduct.options.map((option) => {
                const isSelected = selectedOptionId === option.id;
                return (
                  <Button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    variant="outline"
                    className={
                      isSelected
                        ? "border-app-accent-border bg-app-accent-surface h-auto min-h-11 w-full justify-between px-3 py-2.5 text-left whitespace-normal"
                        : "h-auto min-h-11 w-full justify-between px-3 py-2.5 text-left whitespace-normal"
                    }
                    onClick={() => setSelectedOptionId(option.id)}
                  >
                    <Row gap={2} align="center" wrap={false}>
                      <OptionColorDot color={option.color} size="md" />
                      <Text as="span" size="sm" weight="medium">
                        {option.description}
                      </Text>
                    </Row>
                    <Row
                      gap={2}
                      align="center"
                      wrap={false}
                      className="shrink-0"
                    >
                      {option.priceAdd > 0 ? (
                        <Text
                          as="span"
                          size="xs"
                          font="mono"
                          weight="medium"
                          tone="muted"
                        >
                          +{formatMoney(option.priceAdd, currency)}
                        </Text>
                      ) : null}
                      {isSelected ? (
                        <Check
                          className="text-app-accent size-4 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </Row>
                  </Button>
                );
              })}
            </Stack>
          ) : null
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPickerProductId(null);
                setSelectedOptionId(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={!canWrite || selectedOptionId === null}
              onClick={handleConfirmOption}
            >
              {selectedPickerOption
                ? `Add to cart · ${formatMoney(pickerDisplayPrice, currency)}`
                : "Add to cart"}
            </Button>
          </FormActions>
        }
      />

      <FpsQrDialog
        open={fpsQrTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFpsQrTarget(null);
          }
        }}
        paymentSettings={paymentSettings}
        currency={currency}
        amount={fpsQrTarget?.amount ?? 0}
        itemCount={fpsQrTarget?.itemCount ?? 0}
        orderNumber={fpsQrTarget?.orderNumber}
        canCompleteSale={
          Boolean(fpsQrTarget?.isCurrentCart) && canWrite && lines.length > 0
        }
        submitting={submitting}
        onCompleteSale={
          fpsQrTarget?.isCurrentCart ? completeSale : undefined
        }
        onOpenSettings={onOpenSettings}
      />
    </Stack>
  );
}
