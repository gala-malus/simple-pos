import { Overlay } from "@goodwork/ui/components/overlay";
import { Progress } from "@goodwork/ui/components/progress";
import { FormActions } from "@goodwork/ui/components/form";
import {
  getDeviceId,
  useApp,
  useCollection,
  useSurfaceColor,
} from "@goodwork/app-sdk";
import type { BackupFile } from "@goodwork/app-sdk";
import "./theme.css";
import { AppFrame } from "@goodwork/ui/components/app-frame";
import { Button } from "@goodwork/ui/components/button";
import { Choice } from "@goodwork/ui/components/choice";
import { Notice } from "@goodwork/ui/components/notice";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import {
  History,
  Settings,
  ShoppingBag,
  SquarePen,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { EditItemsPanel } from "./components/EditItemsPanel";
import type { MenuImportMode } from "./components/EditItemsPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { FpsQrDialog } from "./components/FpsQrDialog";
import type { SalesImportMode } from "./components/HistoryPanel";
import { OrderPanel } from "./components/OrderPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { BRAND_LOGO_SRC } from "./logo-data";
import { DEMO_MENU_CSV, buildDemoSalesCsv } from "./demo-data";
import { parseMenuCsv, parseSalesCsv } from "./pos-core.js";
import {
  PAYMENT_SETTINGS_ID,
  STYLING_RECORD_ID,
  buildOrderLines,
  buildSaleLineFields,
  CUSTOM_CURRENCY_CODE,
  applyOrderAdjustments,
  calculateItemCount,
  deviceTagFromId,
  formatMoney,
  formatOrderNumber,
  getMoveAnchor,
  getNextOrderNumber,
  makeOrderLineKey,
  parseCategories,
  parsePaymentSettings,
  parseProducts,
  parseRegisterSettings,
  parseSales,
  parseStylingSettings,
  registerCustomCurrency,
  serializeProductOptions,
} from "./pos-logic";
import type {
  Category,
  ImportedMenuItem,
  ImportedSale,
  OrderAdjustments,
  OrderLine,
  PaymentSettings,
  ProductOption,
  RegisterSettings,
  StylingSettings,
} from "./pos-logic";
import { getContrastTextColor, isTintedCanvasColor } from "./styling-core.js";
import { syncPwaIdentity } from "./pwa-meta";
import { subscribeToasts } from "./toast";
import { toast } from "./toast";
import { buildReceiptHtml, printReceiptHtml } from "./receipt.js";
import type { ReceiptSale } from "./receipt";
import { SaleDetailDialog } from "./components/SaleDetailDialog";
import type { Sale } from "./pos-core.js";
import type { ToastItem } from "./toast";
import {
  exportBackupFile,
  getLastBackupAt,
  isBackupStale,
  markBackedUp,
  readBackupFile,
  restoreFromBackup,
} from "./backup";

type PanelId = "order" | "edit" | "history" | "settings";

function useCompactHeader(): boolean {
  const [compact, setCompact] = useState<boolean>(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia("(max-width: 679px)").matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(max-width: 679px)");
    setCompact(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setCompact(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  }, []);

  return compact;
}

function printSaleReceipt(
  sale: ReceiptSale,
  shopName: string,
  logoDataUrl: string,
  currency: string
) {
  const html = buildReceiptHtml(sale, { shopName, logoDataUrl, currency });
  const ok = printReceiptHtml(html);
  toast(ok ? `Receipt for order #${formatOrderNumber(sale)} sent to printer.` : "Could not open the print dialog.", ok ? "success" : "error");
}

function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    return subscribeToasts((t) => {
      setItems((prev) => [...prev.slice(-3), t]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== t.id));
      }, 4500);
    });
  }, []);
  if (items.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-80 flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto rounded-lg px-3 py-2 text-sm shadow-lg"
          style={{
            background: "var(--card, #ffffff)",
            color: "var(--card-foreground, #1a1a1a)",
            border: "1px solid var(--border, #e5e5e5)",
            borderLeft: `4px solid ${
              t.tone === "error" ? "#dc2626" : t.tone === "success" ? "#16a34a" : "#2563eb"
            }`,
          }}
        >
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1">{t.text}</span>
            {t.actions?.length ? (
              <div className="flex shrink-0 items-center gap-1">
                {t.actions.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={a.label}
                    title={a.label}
                    className="text-app-accent hover:bg-accent/50 rounded-md p-1.5"
                    onClick={() => {
                      a.run();
                      setItems((prev) => prev.filter((x) => x.id !== t.id));
                    }}
                  >
                    {a.icon ?? a.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const app = useApp();
  const categoriesCollection = useCollection("categories");
  const productsCollection = useCollection("products");
  const salesCollection = useCollection("sales");
  const settingsCollection = useCollection("settings");
  const stylingCollection = useCollection("styling");

  const categories = parseCategories(categoriesCollection.items);
  const products = parseProducts(productsCollection.items);
  const sales = parseSales(salesCollection.items);
  const paymentSettings = parsePaymentSettings(settingsCollection.items);
  const registerSettings = parseRegisterSettings(settingsCollection.items);
  registerCustomCurrency(registerSettings.customCurrency);
  const stylingSettings = parseStylingSettings(stylingCollection.items);

  useSurfaceColor(stylingSettings.backgroundColor);

  useEffect(() => {
    const root = document.documentElement.style;
    const tinted = isTintedCanvasColor(stylingSettings.backgroundColor);
    const effectiveAccent =
      stylingSettings.accentColor || stylingSettings.textColor;
    document.documentElement.dataset.surfaceMode = tinted ? "tinted" : "white";
    root.setProperty("--pos-bg", stylingSettings.backgroundColor);
    root.setProperty("--pos-fg", stylingSettings.textColor);
    root.setProperty("--pos-accent", effectiveAccent);
    root.setProperty("--pos-on-fg", getContrastTextColor(effectiveAccent));
    if (stylingSettings.headerColor !== "") {
      root.setProperty("--pos-header-bg", stylingSettings.headerColor);
    } else if (tinted) {
      root.setProperty(
        "--pos-header-bg",
        `color-mix(in srgb, ${stylingSettings.backgroundColor} 52%, #ffffff)`
      );
    } else {
      root.setProperty(
        "--pos-header-bg",
        `color-mix(in srgb, ${stylingSettings.backgroundColor} 92%, ${stylingSettings.textColor})`
      );
    }
  }, [
    stylingSettings.backgroundColor,
    stylingSettings.headerColor,
    stylingSettings.textColor,
    stylingSettings.accentColor,
  ]);

  useEffect(() => {
    syncPwaIdentity(stylingSettings);
  }, [
    stylingSettings.brandName,
    stylingSettings.logoDataUrl,
    stylingSettings.logoMode,
    stylingSettings.backgroundColor,
    stylingSettings.headerColor,
  ]);

  const compactHeader = useCompactHeader();
  const [activePanel, setActivePanel] = useState<PanelId>("order");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submittingSale, setSubmittingSale] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{
    tone: "success" | "error";
    message: string;
    sale?: {
      orderNumber: number;
      deviceTag?: string;
      total: number;
      itemCount: number;
    };
  } | null>(null);

  const canWrite = app.role === "editor" && app.connection === "connected";

  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem("simple-pos-last-backup-at");
    } catch {
      return null;
    }
  });
  const [storagePercent, setStoragePercent] = useState<number | null>(null);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [qrTargetSale, setQrTargetSale] = useState<Sale | null>(null);

  useEffect(() => {
    let cancelled = false;
    const update = async () => {
      try {
        const estimate = await navigator.storage?.estimate?.();
        if (cancelled) return;
        if (estimate && estimate.quota) {
          const pct = Math.round(((estimate.usage ?? 0) / estimate.quota) * 100);
          setStoragePercent(Number.isFinite(pct) ? pct : null);
        }
      } catch {
        /* estimate unavailable */
      }
    };
    void update();
    return () => {
      cancelled = true;
    };
  }, [lastBackupAt, sales]);

  async function handleBackup(): Promise<{ outcome: "saved" | "shared" | "downloaded"; filename: string }> {
    const result = await exportBackupFile();
    const stamp = new Date().toISOString();
    try {
      window.localStorage.setItem("simple-pos-last-backup-at", stamp);
    } catch {
      /* ignore */
    }
    setLastBackupAt(stamp);
    return result;
  }

  async function handleRestoreBackup(backup: BackupFile): Promise<void> {
    await restoreFromBackup(backup);
    const stamp = new Date().toISOString();
    try {
      window.localStorage.setItem("simple-pos-last-backup-at", stamp);
    } catch {
      /* ignore */
    }
    setLastBackupAt(stamp);
  }

  function handleAddUnit(productId: string, optionId?: string) {
    setOrderFeedback(null);
    const key = makeOrderLineKey(productId, optionId ?? "");
    setQuantities((current) => ({
      ...current,
      [key]: (current[key] ?? 0) + 1,
    }));
  }

  function handleSetLineQuantity(lineKey: string, nextQty: number) {
    setOrderFeedback(null);
    setQuantities((current) => {
      const updated = { ...current };
      if (nextQty <= 0) {
        delete updated[lineKey];
      } else {
        updated[lineKey] = nextQty;
      }
      return updated;
    });
  }

  function handleClearOrder() {
    setQuantities({});
    setOrderFeedback(null);
  }

  async function handleCompleteSale(adjustments: OrderAdjustments = {}) {
    if (!canWrite || submittingSale) {
      return;
    }
    const lines = buildOrderLines(products, quantities);
    if (lines.length === 0) {
      return;
    }
    const orderNumber = getNextOrderNumber(sales);
    const deviceTag = deviceTagFromId(getDeviceId());
    const orderLabel = formatOrderNumber({ orderNumber, deviceTag });
    const lineFields = buildSaleLineFields(lines);
    const subtotal = lineFields.total;
    const discountPercent = Math.min(
      100,
      Math.max(0, adjustments.discountPercent ?? 0)
    );
    const couponAmount = Math.max(0, adjustments.couponAmount ?? 0);
    const notes = (adjustments.notes ?? "").trim();
    const saleTotal = applyOrderAdjustments(
      subtotal,
      discountPercent,
      couponAmount
    );
    const saleId = crypto.randomUUID();

    setSubmittingSale(true);
    setOrderFeedback(null);
    try {
      await salesCollection.put(saleId, {
        cashier: app.user.name || "Cashier",
        createdAt: new Date().toISOString(),
        deviceTag: deviceTagFromId(getDeviceId()),
        orderNumber,
        subtotal,
        discountPercent,
        couponAmount,
        notes,
        itemCount: lineFields.itemCount,
        itemsJson: lineFields.itemsJson,
        itemsSummary: lineFields.itemsSummary,
        total: saleTotal,
      });
      setQuantities({});
      setOrderFeedback({
        message: `Sale #${orderLabel} recorded — ${formatMoney(saleTotal, registerSettings.currency)}.`,
        sale: {
          id: saleId,
          orderNumber,
          deviceTag,
          createdAt: new Date().toISOString(),
          cashier: app.user.name || "Cashier",
          itemCount: lineFields.itemCount,
          total: saleTotal,
          itemsSummary: lineFields.itemsSummary,
          items: lines,
          subtotal,
          discountPercent,
          couponAmount,
          notes,
        },
        tone: "success",
      });
      // Demo analytics hook (see public/analytics.js): anonymous count only.
      document.dispatchEvent(new CustomEvent("pos:sale"));


    } catch (error) {
      setOrderFeedback({
        message:
          error instanceof Error
            ? error.message
            : "Could not record the sale. Check your connection and try again.",
        tone: "error",
      });
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleAddCategory(name: string) {
    await categoriesCollection.put(crypto.randomUUID(), { name });
  }

  async function handleRemoveCategory(category: Category) {
    await categoriesCollection.remove(category.id);
    const affected = products.filter(
      (product) => product.category === category.name
    );
    for (const product of affected) {
      await productsCollection.put(product.id, { category: "" });
    }
  }

  async function handleAddProduct(
    name: string,
    price: number,
    category: string,
    optionsEnabled: boolean,
    options: readonly ProductOption[]
  ) {
    await productsCollection.put(crypto.randomUUID(), {
      category,
      name,
      optionsEnabled,
      optionsJson: serializeProductOptions(options),
      price,
    });
  }

  async function handleUpdateProduct(
    id: string,
    name: string,
    price: number,
    category: string,
    optionsEnabled: boolean,
    options: readonly ProductOption[]
  ) {
    await productsCollection.put(id, {
      category,
      name,
      optionsEnabled,
      optionsJson: serializeProductOptions(options),
      price,
    });
  }

  async function handleRemoveProduct(id: string) {
    await productsCollection.remove(id);
    setQuantities((current) => {
      const prefix = `${id}::`;
      const keysToRemove = Object.keys(current).filter(
        (key) => key === id || key.startsWith(prefix)
      );
      if (keysToRemove.length === 0) {
        return current;
      }
      const updated = { ...current };
      for (const key of keysToRemove) {
        delete updated[key];
      }
      return updated;
    });
  }

  async function handleMoveProduct(index: number, direction: "up" | "down") {
    const ids = products.map((item) => item.id);
    const targetId = ids[index];
    if (targetId === undefined) {
      return;
    }
    const { moved, afterId } = getMoveAnchor(ids, index, direction);
    if (!moved) {
      return;
    }
    await productsCollection.move(targetId, afterId);
  }

  async function handleImportMenu(
    items: readonly ImportedMenuItem[],
    mode: MenuImportMode
  ): Promise<{ itemsImported: number; categoriesAdded: number }> {
    const knownCategories = new Map<string, string>();
    if (mode === "replace") {
      for (const product of products) {
        await productsCollection.remove(product.id);
      }
      for (const category of categories) {
        await categoriesCollection.remove(category.id);
      }
      setQuantities({});
    } else {
      for (const category of categories) {
        knownCategories.set(category.name.toLowerCase(), category.name);
      }
    }

    let categoriesAdded = 0;
    for (const item of items) {
      if (item.category === "") {
        continue;
      }
      const key = item.category.toLowerCase();
      if (!knownCategories.has(key)) {
        await categoriesCollection.put(crypto.randomUUID(), {
          name: item.category,
        });
        knownCategories.set(key, item.category);
        categoriesAdded += 1;
      }
    }

    let itemsImported = 0;
    for (const item of items) {
      const canonicalCategory =
        item.category === ""
          ? ""
          : (knownCategories.get(item.category.toLowerCase()) ?? item.category);
      await productsCollection.put(crypto.randomUUID(), {
        category: canonicalCategory,
        name: item.name,
        optionsEnabled: item.optionsEnabled,
        optionsJson: serializeProductOptions(item.options),
        price: item.price,
      });
      itemsImported += 1;
    }

    return { categoriesAdded, itemsImported };
  }

  async function handleUpdateSale(
    saleId: string,
    lines: readonly OrderLine[]
  ) {
    const lineFields = buildSaleLineFields(lines);
    await salesCollection.put(saleId, lineFields);
  }

  async function handleDeleteSale(saleId: string) {
    await salesCollection.remove(saleId);
  }

  async function handleClearAllSales(): Promise<number> {
    const idsToRemove = sales.map((sale) => sale.id);
    let removed = 0;
    for (const id of idsToRemove) {
      await salesCollection.remove(id);
      removed += 1;
    }
    return removed;
  }

  async function handleImportSales(
    records: readonly ImportedSale[],
    mode: SalesImportMode
  ): Promise<number> {
    let nextOrder = 1;
    if (mode === "replace") {
      for (const existing of sales) {
        await salesCollection.remove(existing.id);
      }
    } else {
      nextOrder = getNextOrderNumber(sales);
    }

    let imported = 0;
    for (const record of records) {
      const orderNumber =
        record.orderNumber !== null && record.orderNumber > 0
          ? record.orderNumber
          : nextOrder;
      if (orderNumber >= nextOrder) {
        nextOrder = orderNumber + 1;
      }
      await salesCollection.put(crypto.randomUUID(), {
        cashier: record.cashier,
        createdAt: record.createdAt,
        itemCount: record.itemCount,
        itemsJson: record.itemsJson,
        itemsSummary: record.itemsSummary,
        orderNumber,
        total: record.total,
      });
      imported += 1;
    }
    return imported;
  }

  async function handleLoadDemoData() {
    if (demoLoading) return;
    setDemoLoading(true);
    try {
      const menu = parseMenuCsv(DEMO_MENU_CSV);
      await handleImportMenu(menu.items, "replace");
      const demoProducts = menu.items.map((item, index) => ({
        id: `demo-${String(index + 1)}`,
        name: item.name,
        category: item.category,
        price: item.price,
        options: item.options,
        optionsEnabled: item.optionsEnabled,
      }));
      const parsed = parseSalesCsv(buildDemoSalesCsv(), demoProducts, "Cashier");
      const imported = await handleImportSales(parsed.sales, "replace");
      toast(
        `Demo data loaded — ${String(menu.items.length)} items and ${String(imported)} sales.`,
        "success"
      );
    } catch {
      toast("Could not load demo data. Try again.", "error");
    } finally {
      setDemoLoading(false);
      setDemoConfirmOpen(false);
    }
  }

  async function handleSavePaymentSettings(next: PaymentSettings) {
    await settingsCollection.put(PAYMENT_SETTINGS_ID, {
      currency: registerSettings.currency,
      customCurrency: registerSettings.customCurrency,
      fpsEnabled: next.fpsEnabled,
      fpsId: next.fpsId.trim(),
      hideAllCategory: registerSettings.hideAllCategory,
    });
  }

  async function handleSaveRegisterSettings(next: RegisterSettings) {
    await settingsCollection.put(PAYMENT_SETTINGS_ID, {
      currency: next.currency,
      customCurrency:
        next.currency === CUSTOM_CURRENCY_CODE ? next.customCurrency : null,
      fpsEnabled: paymentSettings.fpsEnabled,
      fpsId: paymentSettings.fpsId,
      hideAllCategory: next.hideAllCategory,
    });
  }

  async function handleSaveStylingSettings(next: StylingSettings) {
    await stylingCollection.put(STYLING_RECORD_ID, {
      accentColor: next.accentColor,
      backgroundColor: next.backgroundColor,
      brandName: next.brandName,
      headerColor: next.headerColor,
      logoDataUrl: next.logoMode === "custom" ? next.logoDataUrl : "",
      logoMode: next.logoMode,
      textColor: next.textColor,
      themeId: next.themeId,
    });
  }

  const activeOrderUnits = calculateItemCount(
    buildOrderLines(products, quantities)
  );

  const panelOptions = [
    {
      label:
        activeOrderUnits > 0
          ? `Order (${String(activeOrderUnits)})`
          : "Order",
      value: "order",
    },
    { label: "Edit items", value: "edit" },
    {
      label:
        sales.length > 0 ? `History (${String(sales.length)})` : "History",
      value: "history",
    },
    { label: "Settings", value: "settings" },
  ];

  const compactPanelTabs: readonly {
    value: PanelId;
    label: string;
    badge?: number;
    icon: ReactNode;
  }[] = [
    {
      badge: activeOrderUnits > 0 ? activeOrderUnits : undefined,
      icon: <ShoppingBag className="size-4" aria-hidden="true" />,
      label:
        activeOrderUnits > 0
          ? `Order (${String(activeOrderUnits)})`
          : "Order",
      value: "order",
    },
    {
      icon: <SquarePen className="size-4" aria-hidden="true" />,
      label: "Edit items",
      value: "edit",
    },
    {
      icon: <History className="size-4" aria-hidden="true" />,
      label:
        sales.length > 0 ? `History (${String(sales.length)})` : "History",
      value: "history",
    },
    {
      icon: <Settings className="size-4" aria-hidden="true" />,
      label: "Settings",
      value: "settings",
    },
  ];

  return (
    <>
    <AppFrame
      layout={{
        aside: null,
        body: { center: false, padded: false, scroll: true },
        fit: true,
      }}
      header={
        <Row
          justify="between"
          align="center"
          gap={2}
          wrap={false}
          className="mx-auto w-full max-w-5xl"
        >
          <Row align="center" gap={2} wrap={false} className="min-w-0 flex-1">
            {stylingSettings.logoMode === "default" ? (
              <img
                src={BRAND_LOGO_SRC}
                alt={stylingSettings.brandName}
                width={480}
                height={135}
                className="h-8 w-auto max-w-full shrink-0 object-contain select-none sm:h-11"
              />
            ) : stylingSettings.logoMode === "custom" &&
              stylingSettings.logoDataUrl !== "" ? (
              <img
                src={stylingSettings.logoDataUrl}
                alt={stylingSettings.brandName}
                className="h-8 w-auto max-w-36 shrink-0 object-contain select-none sm:h-11 sm:max-w-52"
              />
            ) : (
              <Text as="h1" size="base" weight="semibold" truncate>
                {stylingSettings.brandName}
              </Text>
            )}
          </Row>

          <Row align="center" gap={2} wrap={false} className="shrink-0">
            {!compactHeader ? (
              <Notice
                layout="connection"
                connection={app.connection}
                accessRole={app.role}
              />
            ) : null}

            {compactHeader ? (
              <Row
                role="group"
                aria-label="POS panels"
                align="center"
                gap={0}
                wrap={false}
                className="border-border bg-muted/60 shrink-0 rounded-full border p-0.5"
              >
                {compactPanelTabs.map((tab) => {
                  const isActive = activePanel === tab.value;
                  return (
                    <Button
                      key={tab.value}
                      type="button"
                      aria-pressed={isActive}
                      aria-label={tab.label}
                      title={tab.label}
                      variant="ghost"
                      size="sm"
                      className={
                        isActive
                          ? "bg-card text-foreground hover:bg-card h-8 min-w-8 gap-1 rounded-full px-2 shadow-xs"
                          : "text-muted-foreground h-8 min-w-8 gap-1 rounded-full px-2"
                      }
                      onClick={() => setActivePanel(tab.value)}
                    >
                      {tab.icon}
                      {tab.badge !== undefined ? (
                        <Text
                          as="span"
                          size="xs"
                          font="mono"
                          weight="semibold"
                        >
                          {tab.badge}
                        </Text>
                      ) : null}
                    </Button>
                  );
                })}
              </Row>
            ) : (
              <Choice
                inline
                presentation="tabs"
                label="POS panels"
                className="gap-0 [&_[data-slot=tabs-content]]:hidden"
                options={panelOptions}
                value={activePanel}
                onValueChange={(next) => {
                  if (
                    next === "order" ||
                    next === "edit" ||
                    next === "history" ||
                    next === "settings"
                  ) {
                    setActivePanel(next);
                  }
                }}
              />
            )}
          </Row>
        </Row>
      }
      body={
        <Stack grow className="mx-auto w-full max-w-5xl">
          {activePanel === "order" ? (
            <OrderPanel
              products={products}
              categories={categories}
              quantities={quantities}
              paymentSettings={paymentSettings}
              registerSettings={registerSettings}
              canWrite={canWrite}
              submitting={submittingSale}
              feedback={orderFeedback}
              onAddUnit={handleAddUnit}
              onSetLineQuantity={handleSetLineQuantity}
              onClearOrder={handleClearOrder}
              onCompleteSale={(adjustments) => {
                void handleCompleteSale(adjustments);
              }}
              onPrintReceipt={(sale) =>
                printSaleReceipt(
                  sale,
                  stylingSettings.brandName,
                  stylingSettings.logoMode === "custom" ? stylingSettings.logoDataUrl : "",
                  registerSettings.currency
                )
              }
              onOpenSale={(sale) => setDetailSale(sale)}
              onOpenEdit={() => setActivePanel("edit")}
              onOpenSettings={() => setActivePanel("settings")}
              onLoadDemoData={() => setDemoConfirmOpen(true)}
            />
          ) : null}

          {activePanel === "edit" ? (
            <EditItemsPanel
              products={products}
              categories={categories}
              currency={registerSettings.currency}
              canWrite={canWrite}
              onAddCategory={handleAddCategory}
              onRemoveCategory={handleRemoveCategory}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onRemoveProduct={handleRemoveProduct}
              onMoveProduct={handleMoveProduct}
              onImportMenu={handleImportMenu}
            />
          ) : null}

          {activePanel === "history" ? (
            <HistoryPanel
              sales={sales}
              products={products}
              currency={registerSettings.currency}
              paymentSettings={paymentSettings}
              defaultCashier={app.user.name || "Cashier"}
              canWrite={canWrite}
              onOpenOrder={() => setActivePanel("order")}
              onOpenSettings={() => setActivePanel("settings")}
              onUpdateSale={handleUpdateSale}
              onDeleteSale={handleDeleteSale}
              onClearAllSales={handleClearAllSales}
              onImportSales={handleImportSales}
              lastBackupAt={lastBackupAt}
              storagePercent={storagePercent}
              onOpenSale={(sale) => setDetailSale(sale)}
              onPrintReceipt={(sale) =>
                printSaleReceipt(
                  sale,
                  stylingSettings.brandName,
                  stylingSettings.logoMode === "custom" ? stylingSettings.logoDataUrl : "",
                  registerSettings.currency
                )
              }
            />
          ) : null}

          {activePanel === "settings" ? (
            <SettingsPanel
              paymentSettings={paymentSettings}
              registerSettings={registerSettings}
              stylingSettings={stylingSettings}
              canWrite={canWrite}
              onSavePaymentSettings={handleSavePaymentSettings}
              onSaveRegisterSettings={handleSaveRegisterSettings}
              onSaveStylingSettings={handleSaveStylingSettings}
              lastBackupAt={lastBackupAt}
              storagePercent={storagePercent}
              onBackup={handleBackup}
              onRestoreBackup={handleRestoreBackup}
            />
          ) : null}
        </Stack>
      }
    />
    <Overlay
      open={demoConfirmOpen}
      onOpenChange={(open) => {
        if (!open && !demoLoading) {
          setDemoConfirmOpen(false);
        }
      }}
      title="Load demo data?"
      description="This replaces your current items, categories, and sales history with a sample shop: 22 items across 5 categories and about 8 weeks of sales. Useful for trying the app out; use Clear all and a menu import later to start fresh."
      actions={
        <FormActions justify="end" gap={2}>
          <Button
            variant="ghost"
            disabled={demoLoading}
            onClick={() => setDemoConfirmOpen(false)}
          >
            Cancel
          </Button>
          <Button
            variant="accent"
            disabled={demoLoading}
            onClick={() => {
              void handleLoadDemoData();
            }}
            icon={
              demoLoading ? (
                <Progress kind="spinner" size="sm" label="Loading demo data" />
              ) : undefined
            }
          >
            {demoLoading ? "Loading…" : "Load demo data"}
          </Button>
        </FormActions>
      }
    />
    <SaleDetailDialog
      sale={detailSale}
      currency={registerSettings.currency}
      onClose={() => setDetailSale(null)}
      onPrint={(sale) =>
        printSaleReceipt(
          sale,
          stylingSettings.brandName,
          stylingSettings.logoMode === "custom" ? stylingSettings.logoDataUrl : "",
          registerSettings.currency
        )
      }
      onShowPaymentCode={(sale) => {
        setDetailSale(null);
        setQrTargetSale(sale);
      }}
    />
    {qrTargetSale ? (
      <FpsQrDialog
        open
        onOpenChange={(open) => {
          if (!open) {
            setQrTargetSale(null);
          }
        }}
        paymentSettings={paymentSettings}
        currency={registerSettings.currency}
        amount={qrTargetSale.total}
        itemCount={qrTargetSale.itemCount}
        orderNumber={qrTargetSale.orderNumber}
        deviceTag={qrTargetSale.deviceTag}
        onOpenSettings={() => setQrTargetSale(null)}
      />
    ) : null}
    <Toaster />
    </>
  );
}
