import { isBackupStale } from "../backup";
import { saveTextFile, SaveCancelledError } from "../file-save";
import { printReceiptHtml } from "../receipt.js";
import type { ReceiptSale } from "../receipt";
import { toast } from "../toast";
import { Button } from "@goodwork/ui/components/button";
import { Choice } from "@goodwork/ui/components/choice";
import { Field } from "@goodwork/ui/components/field";
import { FormActions } from "@goodwork/ui/components/form";
import { Input } from "@goodwork/ui/components/input";
import { Item } from "@goodwork/ui/components/item";
import { Notice } from "@goodwork/ui/components/notice";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Table } from "@goodwork/ui/components/table";
import { Text } from "@goodwork/ui/components/text";
import { Download, Minus, Pencil, Plus, Printer, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";

import {
  addProductToOrderLines,
  buildExportFilename,
  buildSalesCsv,
  calculateItemCount,
  calculateOrderTotal,
  formatMoney,
  formatOrderLineLabel,
  formatSaleDateParts,
  getOrderLineKey,
  hasActiveOptions,
  parseSalesCsv,
  roundMoney,
  updateOrderLinesQuantity,
} from "../pos-logic";
import type {
  ImportedSale,
  OrderLine,
  PaymentSettings,
  Product,
  Sale,
} from "../pos-logic";
import { ItemPerformanceChart } from "./ItemPerformanceChart";
import { OptionColorDot } from "./OptionListEditor";

export type SalesImportMode = "append" | "replace";

interface HistoryPanelProps {
  sales: readonly Sale[];
  products: readonly Product[];
  currency: string;
  paymentSettings: PaymentSettings;
  defaultCashier: string;
  canWrite: boolean;
  onOpenOrder: () => void;
  onOpenSettings: () => void;
  onUpdateSale: (saleId: string, lines: readonly OrderLine[]) => Promise<void>;
  onDeleteSale: (saleId: string) => Promise<void>;
  onClearAllSales: () => Promise<number>;
  onImportSales: (
    records: readonly ImportedSale[],
    mode: SalesImportMode
  ) => Promise<number>;
  lastBackupAt: string | null;
  storagePercent: number | null;
  onPrintReceipt: (sale: ReceiptSale) => void;
  onOpenSale: (sale: Sale) => void;
}

export function HistoryPanel({
  sales,
  products,
  currency,
  paymentSettings,
  defaultCashier,
  canWrite,
  lastBackupAt,
  storagePercent,
  onPrintReceipt,
  onOpenSale,
  onOpenOrder,
  onOpenSettings,
  onUpdateSale,
  onDeleteSale,
  onClearAllSales,
  onImportSales,
}: HistoryPanelProps) {
  const [statusNotice, setStatusNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [editLines, setEditLines] = useState<OrderLine[]>([]);
  const [addProductId, setAddProductId] = useState<string | null>(null);
  const [addOptionId, setAddOptionId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingSale, setDeletingSale] = useState<Sale | null>(null);
  const [deletingOne, setDeletingOne] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [clearAllError, setClearAllError] = useState<string | null>(null);

  const [period, setPeriod] = useState<"all" | "today" | "7d" | "30d">("all");
  const [visibleCount, setVisibleCount] = useState(20);

  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<SalesImportMode>("append");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalRevenue = roundMoney(
    sales.reduce((sum, sale) => sum + sale.total, 0)
  );
  const editTotal = calculateOrderTotal(editLines);
  const editCount = calculateItemCount(editLines);

  const selectedAddProduct =
    addProductId !== null
      ? (products.find((item) => item.id === addProductId) ?? null)
      : null;
  const selectedAddProductHasOptions = hasActiveOptions(selectedAddProduct);
  const effectiveAddOptionId =
    selectedAddProduct && selectedAddProductHasOptions
      ? selectedAddProduct.options.some((opt) => opt.id === addOptionId)
        ? addOptionId
        : (selectedAddProduct.options[0]?.id ?? null)
      : null;

  const parsedImport =
    importCsvText.trim() === ""
      ? { errors: [], sales: [] }
      : parseSalesCsv(importCsvText, products, defaultCashier);

  const importRevenue = roundMoney(
    parsedImport.sales.reduce((sum, sale) => sum + sale.total, 0)
  );

  async function handleExportCsv() {
    if (sales.length === 0) {
      return;
    }
    const filename = buildExportFilename();
    const csv = `\uFEFF${buildSalesCsv(sales)}`;
    try {
      await saveTextFile(filename, csv, "text/csv;charset=utf-8");
      const message = `Exported ${String(sales.length)} ${sales.length === 1 ? "sale" : "sales"} to ${filename}.`;
      setStatusNotice({ message, tone: "success" });
      toast(message, "success");
    } catch (error) {
      if (error instanceof SaveCancelledError) return;
      const message =
        error instanceof Error ? error.message : "Could not export the CSV.";
      setStatusNotice({ message, tone: "error" });
      toast(message, "error");
    }
  }

  function openImportDialog() {
    setImportCsvText("");
    setImportFileName(null);
    setImportMode("append");
    setImportError(null);
    setStatusNotice(null);
    setImportOpen(true);
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      const content = await file.text();
      setImportCsvText(content);
      setImportFileName(file.name);
      setImportError(null);
    } catch {
      setImportError("Could not read that file. Make sure it is a CSV file.");
    }
  }

  async function handleConfirmImport() {
    if (!canWrite || importing) {
      return;
    }
    if (parsedImport.sales.length === 0) {
      setImportError("Add at least one valid sale row to import.");
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const count = await onImportSales(parsedImport.sales, importMode);
      setImportOpen(false);
      setStatusNotice({
        message: `${importMode === "replace" ? "Replaced history with" : "Imported"} ${String(count)} ${count === 1 ? "sale" : "sales"}.`,
        tone: "success",
      });
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "Could not import sales. Try again."
      );
    } finally {
      setImporting(false);
    }
  }

  function openEditDialog(sale: Sale) {
    setEditingSale(sale);
    setEditLines(sale.items.map((line) => ({ ...line })));
    const firstProduct = products[0] ?? null;
    setAddProductId(firstProduct?.id ?? null);
    setAddOptionId(
      firstProduct && hasActiveOptions(firstProduct)
        ? (firstProduct.options[0]?.id ?? null)
        : null
    );
    setEditError(null);
    setStatusNotice(null);
  }

  function handleAddCatalogProduct() {
    if (!selectedAddProduct) {
      return;
    }
    const chosenOption =
      selectedAddProductHasOptions && effectiveAddOptionId !== null
        ? (selectedAddProduct.options.find(
            (opt) => opt.id === effectiveAddOptionId
          ) ?? null)
        : null;
    setEditLines((current) =>
      addProductToOrderLines(current, selectedAddProduct, chosenOption)
    );
    setEditError(null);
  }

  async function handleSaveEdit() {
    if (!editingSale || !canWrite || savingEdit) {
      return;
    }
    if (editLines.length === 0) {
      setEditError("Keep at least one item, or delete the sale instead.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await onUpdateSale(editingSale.id, editLines);
      const updatedTotal = calculateOrderTotal(editLines);
      setStatusNotice({
        message: `Sale #${String(editingSale.orderNumber)} updated — ${formatMoney(updatedTotal, currency)}.`,
        tone: "success",
      });
      setEditingSale(null);
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "Could not update this sale. Try again."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  function openDeleteDialog(sale: Sale) {
    setDeletingSale(sale);
    setDeleteError(null);
    setStatusNotice(null);
  }

  async function handleConfirmDelete() {
    if (!deletingSale || !canWrite || deletingOne) {
      return;
    }
    setDeletingOne(true);
    setDeleteError(null);
    try {
      const orderNum = deletingSale.orderNumber;
      await onDeleteSale(deletingSale.id);
      setDeletingSale(null);
      setStatusNotice({
        message: `Sale #${String(orderNum)} deleted.`,
        tone: "success",
      });
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Could not delete this sale. Try again."
      );
    } finally {
      setDeletingOne(false);
    }
  }

  async function handleConfirmClearAll() {
    if (!canWrite || clearingAll) {
      return;
    }
    setClearingAll(true);
    setClearAllError(null);
    try {
      const removedCount = await onClearAllSales();
      setClearAllOpen(false);
      setStatusNotice({
        message: `Cleared ${String(removedCount)} ${removedCount === 1 ? "sale" : "sales"} from history.`,
        tone: "success",
      });
    } catch (error) {
      setClearAllError(
        error instanceof Error
          ? error.message
          : "Could not clear all sales. Some records may remain; try again."
      );
    } finally {
      setClearingAll(false);
    }
  }

  const productOptions = products.map((product) => ({
    label: `${product.name} (${formatMoney(product.price, currency)})`,
    value: product.id,
  }));

  return (
    <Stack pad={4} gap={4} grow>
      {canWrite && (isBackupStale(lastBackupAt) || (storagePercent != null && storagePercent >= 80)) ? (
        <Notice
          tone="warning"
          layout="block"
          actions={
            <Button variant="outline" size="sm" onClick={onOpenSettings}>
              Open backup settings
            </Button>
          }
        >
          {(storagePercent != null && storagePercent >= 80)
            ? "Browser storage is almost full — download a backup before data is lost."
            : "No recent backup — download one from Settings → Data & backup."}
        </Notice>
      ) : null}
      <Row justify="between" align="center" gap={3}>
        <Stack gap={1}>
          <Text as="h2" size="base" weight="semibold">
            Past sales
          </Text>
          <Text size="xs" tone="muted" font="mono" live>
            {sales.length} {sales.length === 1 ? "sale" : "sales"} ·{" "}
            {formatMoney(totalRevenue, currency)} total
          </Text>
        </Stack>

        <Row gap={1} align="center" wrap>
          {([
            ["all", "All time"],
            ["today", "Today"],
            ["7d", "7 days"],
            ["30d", "30 days"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={period === value ? "accent" : "outline"}
              size="xs"
              onClick={() => {
                setPeriod(value);
                setVisibleCount(20);
              }}
            >
              {label}
            </Button>
          ))}
        </Row>

        <Row gap={2} align="center">
          <Button
            variant="outline"
            size="sm"
            disabled={!canWrite || importing || clearingAll}
            onClick={openImportDialog}
            icon={<Upload className="size-4" />}
          >
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={sales.length === 0}
            onClick={() => {
              void handleExportCsv();
            }}
            icon={<Download className="size-4" />}
          >
            Export CSV
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!canWrite || sales.length === 0 || clearingAll}
            onClick={() => {
              setClearAllError(null);
              setClearAllOpen(true);
            }}
            icon={<Trash2 className="size-4" />}
          >
            Clear all
          </Button>
        </Row>
      </Row>

      {statusNotice ? (
        <Notice tone={statusNotice.tone} layout="inline">
          {statusNotice.message}
        </Notice>
      ) : null}

      {sales.length === 0 ? (
        <Stack grow justify="center" align="center" padY={6}>
          <Notice
            layout="empty"
            title="No sales recorded yet"
            body="Completed orders from the Order panel will appear here, or you can import past sales from a CSV file."
            actions={
              <Button variant="accent" onClick={onOpenOrder}>
                Go to Order
              </Button>
            }
          />
        </Stack>
      ) : (
        <Stack gap={4}>
          <ItemPerformanceChart sales={sales} />

          <Stack className="border-border-muted overflow-hidden rounded-xl border">
          <Table>
            <thead className="bg-muted/50 border-border-muted border-b">
              <tr>
                <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                  Order
                </th>
                <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                  Time
                </th>
                <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                  Items
                </th>
                <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium">
                  Qty
                </th>
                <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium">
                  Total
                </th>
                <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-border-muted divide-y">
              {(() => {
                const periodStart = (() => {
                  if (period === "all") return null;
                  const now = new Date();
                  if (period === "today") {
                    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    return d.getTime();
                  }
                  const days = period === "7d" ? 7 : 30;
                  return now.getTime() - days * 24 * 60 * 60 * 1000;
                })();
                const filtered = periodStart
                  ? sales.filter((sale) => new Date(sale.createdAt).getTime() >= periodStart)
                  : sales;
                const visible = filtered.slice(0, visibleCount);
                const remaining = filtered.length - visible.length;
                return visible.map((sale) => {
                const time = formatSaleDateParts(sale.createdAt);
                return (
                  <tr
                    key={sale.id}
                    tabIndex={0}
                    aria-label={`View payment code for sale #${String(sale.orderNumber)}`}
                    className="hover:bg-accent/50 cursor-pointer transition-colors"
                    onClick={() => onOpenSale(sale)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setQrSale(sale);
                      }
                    }}
                  >
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <Text as="span" size="sm" font="mono" weight="medium">
                        #{sale.orderNumber}
                      </Text>
                    </td>
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <Text as="time" size="xs" tone="muted">
                        {time.display}
                      </Text>
                    </td>
                    <td className="max-w-xs px-3 py-2.5 align-top">
                      <Text as="span" size="sm" className="break-words">
                        {sale.itemsSummary}
                      </Text>
                    </td>
                    <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                      <Text as="span" size="sm" font="mono" tone="muted">
                        {sale.itemCount}
                      </Text>
                    </td>
                    <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                      <Text as="span" size="sm" font="mono" weight="medium">
                        {formatMoney(sale.total, currency)}
                      </Text>
                    </td>
                    <td
                      className="px-3 py-1.5 text-right align-top whitespace-nowrap"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <Row gap={1} justify="end" wrap={false}>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Print receipt #${String(sale.orderNumber)}`}
                          onClick={() => onPrintReceipt(sale)}
                          icon={<Printer className="size-3.5" />}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={!canWrite || clearingAll}
                          aria-label={`Edit sale #${String(sale.orderNumber)}`}
                          onClick={() => openEditDialog(sale)}
                          icon={<Pencil className="size-3.5" />}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={!canWrite || clearingAll}
                          aria-label={`Delete sale #${String(sale.orderNumber)}`}
                          onClick={() => openDeleteDialog(sale)}
                          icon={<Trash2 className="size-3.5" />}
                        />
                      </Row>
                    </td>
                  </tr>
                );
              });
              })()}
            </tbody>
          </Table>
          {(() => {
            const periodStart = (() => {
              if (period === "all") return null;
              const now = new Date();
              if (period === "today") {
                const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                return d.getTime();
              }
              const days = period === "7d" ? 7 : 30;
              return now.getTime() - days * 24 * 60 * 60 * 1000;
            })();
            const shown = periodStart
              ? sales.filter((s) => new Date(s.createdAt).getTime() >= periodStart).slice(0, visibleCount).length
              : Math.min(visibleCount, sales.length);
            const remaining = (periodStart
              ? sales.filter((s) => new Date(s.createdAt).getTime() >= periodStart)
              : sales
            ).length - shown;
            return remaining > 0 ? (
              <div className="pt-3 text-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVisibleCount((n) => n + 20)}
                >
                  Show more ({String(remaining)} more)
                </Button>
              </div>
            ) : null;
          })()}
          </Stack>
        </Stack>
      )}

      <Overlay
        mode="dialog"
        open={importOpen}
        onOpenChange={(open) => {
          if (!open && !importing) {
            setImportOpen(false);
            setImportError(null);
          }
        }}
        title="Import past sales from CSV"
        description="Upload an exported sales CSV or paste rows with columns: Order #, Date, Time, Cashier, Items, Item Count, Total."
        body={
          <Stack gap={4}>
            <Row gap={2} align="center">
              <Input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="sr-only"
                aria-label="Choose sales CSV file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  void handleFileSelected(file);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="size-4" />}
              >
                Choose CSV file
              </Button>
              {importFileName ? (
                <Text as="span" size="xs" tone="muted" truncate>
                  {importFileName}
                </Text>
              ) : null}
            </Row>

            <Field
              label="Sales CSV content"
              hint="Matches the Export CSV format, or minimal columns like Date,Items,Total."
              control={(field) => (
                <Input
                  {...field}
                  kind="textarea"
                  rows={5}
                  placeholder={
                    'Order #,Date,Time,Cashier,Items,Item Count,Total\n1,2026-12-19,09:15:00,James,"2x Espresso, 1x Croissant",3,11.25'
                  }
                  value={importCsvText}
                  disabled={importing}
                  onChange={(event) => {
                    setImportCsvText(event.target.value);
                    setImportError(null);
                  }}
                />
              )}
            />

            <Field
              label="Import mode"
              control={(field) => (
                <Choice
                  {...field}
                  inline
                  presentation="radio"
                  value={importMode}
                  disabled={importing}
                  options={[
                    { label: "Append to current history", value: "append" },
                    {
                      label: `Replace current history (${String(sales.length)} ${sales.length === 1 ? "sale" : "sales"})`,
                      value: "replace",
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "append" || value === "replace") {
                      setImportMode(value);
                    }
                  }}
                />
              )}
            />

            {importCsvText.trim() !== "" ? (
              <Stack gap={2}>
                <Text size="xs" font="mono" tone="muted" live>
                  Ready to import {parsedImport.sales.length}{" "}
                  {parsedImport.sales.length === 1 ? "sale" : "sales"} ·{" "}
                  {formatMoney(importRevenue, currency)} total
                </Text>
                {parsedImport.errors.length > 0 ? (
                  <Notice tone="warning" layout="inline">
                    Skipped {parsedImport.errors.length}{" "}
                    {parsedImport.errors.length === 1 ? "row" : "rows"}:{" "}
                    {parsedImport.errors
                      .slice(0, 3)
                      .map(
                        (issue) => `Row ${String(issue.row)} (${issue.message})`
                      )
                      .join("; ")}
                    {parsedImport.errors.length > 3 ? "…" : ""}
                  </Notice>
                ) : null}
              </Stack>
            ) : null}

            {importError ? (
              <Notice tone="error" layout="inline">
                {importError}
              </Notice>
            ) : null}
          </Stack>
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              variant="ghost"
              disabled={importing}
              onClick={() => {
                setImportOpen(false);
                setImportError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={importMode === "replace" ? "destructive" : "accent"}
              disabled={
                !canWrite || importing || parsedImport.sales.length === 0
              }
              onClick={() => {
                void handleConfirmImport();
              }}
              icon={
                importing ? (
                  <Progress kind="spinner" size="sm" label="Importing sales" />
                ) : undefined
              }
            >
              {importing
                ? "Importing…"
                : importMode === "replace"
                  ? `Replace with ${String(parsedImport.sales.length)} ${parsedImport.sales.length === 1 ? "sale" : "sales"}`
                  : `Import ${String(parsedImport.sales.length)} ${parsedImport.sales.length === 1 ? "sale" : "sales"}`}
            </Button>
          </FormActions>
        }
      />

      <Overlay
        mode="dialog"
        open={editingSale !== null}
        onOpenChange={(open) => {
          if (!open && !savingEdit) {
            setEditingSale(null);
            setEditError(null);
          }
        }}
        title={
          editingSale
            ? `Edit sale #${String(editingSale.orderNumber)}`
            : "Edit sale"
        }
        description="Adjust quantities or add items from the catalog. The order total updates automatically."
        body={
          <Stack gap={4}>
            {editLines.length === 0 ? (
              <Notice tone="warning" layout="inline">
                No items left in this sale. Add an item below or cancel and
                delete the sale.
              </Notice>
            ) : (
              <Stack
                as="ul"
                gap={2}
                aria-label="Sale items to edit"
                className="divide-border-muted border-border-muted divide-y rounded-lg border px-3"
              >
                {editLines.map((line) => {
                  const lineKey = getOrderLineKey(line);
                  const fullLabel = formatOrderLineLabel(line);
                  return (
                    <Item
                      as="li"
                      key={lineKey || line.name}
                      variant="row"
                      size="sm"
                      className="px-0 py-2"
                      title={
                        <Stack gap={1}>
                          <Text as="span" size="sm" weight="medium" truncate>
                            {line.name}
                          </Text>
                          {line.optionDescription ? (
                            <Row gap={2} align="center">
                              <OptionColorDot
                                color={line.optionColor}
                                size="xs"
                              />
                              <Text as="span" size="xs" tone="muted" truncate>
                                {line.optionDescription}
                              </Text>
                            </Row>
                          ) : null}
                        </Stack>
                      }
                      meta={
                        <Text as="span" size="xs" font="mono" tone="muted">
                          {formatMoney(line.price, currency)} each ·{" "}
                          {formatMoney(line.price * line.qty, currency)}
                        </Text>
                      }
                      actions={
                        <Row gap={1} align="center" wrap={false}>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={savingEdit}
                            aria-label={`Decrease ${fullLabel} in sale`}
                            onClick={() => {
                              setEditLines((current) =>
                                updateOrderLinesQuantity(
                                  current,
                                  lineKey,
                                  line.qty - 1
                                )
                              );
                              setEditError(null);
                            }}
                            icon={<Minus className="size-3.5" />}
                          />
                          <Text
                            as="span"
                            size="sm"
                            font="mono"
                            weight="medium"
                            textAlign="center"
                            className="min-w-6"
                            live
                          >
                            {line.qty}
                          </Text>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={savingEdit}
                            aria-label={`Increase ${fullLabel} in sale`}
                            onClick={() => {
                              setEditLines((current) =>
                                updateOrderLinesQuantity(
                                  current,
                                  lineKey,
                                  line.qty + 1
                                )
                              );
                              setEditError(null);
                            }}
                            icon={<Plus className="size-3.5" />}
                          />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={savingEdit}
                            aria-label={`Remove ${fullLabel} from sale`}
                            onClick={() => {
                              setEditLines((current) =>
                                updateOrderLinesQuantity(current, lineKey, 0)
                              );
                              setEditError(null);
                            }}
                            icon={<Trash2 className="size-3.5" />}
                          />
                        </Row>
                      }
                    />
                  );
                })}
              </Stack>
            )}

            {productOptions.length > 0 ? (
              <Stack gap={2}>
                <Row align="end" gap={2} wrap={false}>
                  <Stack grow>
                    <Field
                      label="Add item from catalog"
                      control={(field) => (
                        <Choice
                          {...field}
                          options={productOptions}
                          placeholder="Choose an item…"
                          value={addProductId}
                          disabled={savingEdit}
                          onValueChange={(value) => {
                            setAddProductId(value);
                            const nextProduct = products.find(
                              (item) => item.id === value
                            );
                            setAddOptionId(
                              nextProduct && hasActiveOptions(nextProduct)
                                ? (nextProduct.options[0]?.id ?? null)
                                : null
                            );
                          }}
                        />
                      )}
                    />
                  </Stack>
                  <Button
                    variant="outline"
                    disabled={savingEdit || addProductId === null}
                    onClick={handleAddCatalogProduct}
                    icon={<Plus className="size-4" />}
                  >
                    Add
                  </Button>
                </Row>

                {selectedAddProduct && selectedAddProductHasOptions ? (
                  <Field
                    label="Option"
                    control={(field) => (
                      <Choice
                        {...field}
                        options={selectedAddProduct.options.map((opt) => ({
                          label:
                            opt.priceAdd > 0
                              ? `${opt.description} (+${formatMoney(opt.priceAdd, currency)})`
                              : opt.description,
                          value: opt.id,
                        }))}
                        value={effectiveAddOptionId}
                        disabled={savingEdit}
                        onValueChange={(value) => setAddOptionId(value)}
                      />
                    )}
                  />
                ) : null}
              </Stack>
            ) : null}

            <Row
              justify="between"
              align="baseline"
              className="border-border-muted border-t pt-3"
            >
              <Text size="sm" tone="muted">
                Updated total ({editCount} {editCount === 1 ? "unit" : "units"})
              </Text>
              <Text size="base" font="mono" weight="semibold" live>
                {formatMoney(editTotal, currency)}
              </Text>
            </Row>

            {editError ? (
              <Notice tone="error" layout="inline">
                {editError}
              </Notice>
            ) : null}
          </Stack>
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              variant="ghost"
              disabled={savingEdit}
              onClick={() => {
                setEditingSale(null);
                setEditError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="accent"
              disabled={!canWrite || savingEdit || editLines.length === 0}
              onClick={() => {
                void handleSaveEdit();
              }}
              icon={
                savingEdit ? (
                  <Progress kind="spinner" size="sm" label="Saving sale" />
                ) : undefined
              }
            >
              {savingEdit ? "Saving…" : "Save sale"}
            </Button>
          </FormActions>
        }
      />

      <Overlay
        mode="dialog"
        open={deletingSale !== null}
        onOpenChange={(open) => {
          if (!open && !deletingOne) {
            setDeletingSale(null);
            setDeleteError(null);
          }
        }}
        title={
          deletingSale
            ? `Delete sale #${String(deletingSale.orderNumber)}?`
            : "Delete sale?"
        }
        description={
          deletingSale
            ? `This removes ${deletingSale.itemsSummary} (${formatMoney(deletingSale.total, currency)}) from sales history. This cannot be undone.`
            : "This removes the sale from history. This cannot be undone."
        }
        body={
          deleteError ? (
            <Notice tone="error" layout="inline">
              {deleteError}
            </Notice>
          ) : null
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              variant="ghost"
              disabled={deletingOne}
              onClick={() => {
                setDeletingSale(null);
                setDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!canWrite || deletingOne}
              onClick={() => {
                void handleConfirmDelete();
              }}
              icon={
                deletingOne ? (
                  <Progress kind="spinner" size="sm" label="Deleting sale" />
                ) : undefined
              }
            >
              {deletingOne ? "Deleting…" : "Delete sale"}
            </Button>
          </FormActions>
        }
      />


      <Overlay
        mode="dialog"
        open={clearAllOpen}
        onOpenChange={(open) => {
          if (!open && !clearingAll) {
            setClearAllOpen(false);
            setClearAllError(null);
          }
        }}
        title="Clear all sales history?"
        description={`This permanently deletes all ${String(sales.length)} recorded ${sales.length === 1 ? "sale" : "sales"} totaling ${formatMoney(totalRevenue, currency)}. Export a CSV first if you want a backup.`}
        body={
          clearAllError ? (
            <Notice tone="error" layout="inline">
              {clearAllError}
            </Notice>
          ) : null
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              variant="ghost"
              disabled={clearingAll}
              onClick={() => {
                setClearAllOpen(false);
                setClearAllError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!canWrite || clearingAll || sales.length === 0}
              onClick={() => {
                void handleConfirmClearAll();
              }}
              icon={
                clearingAll ? (
                  <Progress
                    kind="spinner"
                    size="sm"
                    label="Clearing all sales"
                  />
                ) : undefined
              }
            >
              {clearingAll ? "Clearing…" : "Clear all sales"}
            </Button>
          </FormActions>
        }
      />
    </Stack>
  );
}
