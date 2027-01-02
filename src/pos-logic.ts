import type { AppRecord } from "@goodwork/app-contract/types";

import {
  CUSTOM_CURRENCY_CODE,
  DEFAULT_CURRENCY,
  deviceTagFromId,
  formatOrderNumber,
  formatCurrencyAmount,
  normalizeCustomCurrency,
  makeOrderLineKey,
  normalizeCategoryName,
  normalizeCurrencyCode,
  normalizeOptionColor,
  parseProductOptionsJson,
  roundMoney,
} from "./pos-core.js";
import type {
  Category,
  CustomCurrency,
  OrderLine,
  Product,
  Sale,
} from "./pos-core.js";
import { DEFAULT_STYLING, normalizeStyling } from "./styling-core.js";
import type { StylingSettings } from "./styling-core.js";

export {
  ALL_CATEGORIES,
  CUSTOM_CURRENCY_CODE,
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCIES,
  UNCATEGORIZED,
  buildCustomCurrencyInfo,
  normalizeCustomCurrency,
  registerCustomCurrency,
  addProductToOrderLines,
  applyOrderAdjustments,
  buildExportFilename,
  buildMenuCsv,
  buildMenuExportFilename,
  buildOrderLines,
  buildSaleLineFields,
  buildSalesCsv,
  calculateItemCount,
  calculateOrderTotal,
  categoryExists,
  collectCategoryNames,
  escapeCsvCell,
  filterProductsByCategory,
  formatCurrencyAmount,
  formatItemsSummary,
  formatOptionsForCsv,
  formatOrderLineLabel,
  formatSaleDateParts,
  getCurrencyInfo,
  getEffectiveUnitPrice,
  deviceTagFromId,
  formatOrderNumber,
  getMoveAnchor,
  getNextOrderNumber,
  getOrderLineKey,
  hasActiveOptions,
  makeOrderLineKey,
  normalizeCategoryName,
  normalizeCurrencyCode,
  normalizeOptionColor,
  normalizeOptionPriceAdd,
  normalizeProductOptions,
  parseCouponAmountInput,
  parseCsvRows,
  parseDiscountPercentInput,
  parseItemsSummaryToLines,
  parseMenuCsv,
  parseOptionPriceAddInput,
  parseOptionsFromCsv,
  parsePriceInput,
  parseProductOptionsJson,
  parseSalesCsv,
  roundMoney,
  serializeProductOptions,
  updateOrderLinesQuantity,
} from "./pos-core.js";
export type {
  Category,
  CurrencyInfo,
  ImportedMenuItem,
  ImportedSale,
  MenuCsvParseError,
  MenuCsvParseResult,
  OrderLine,
  Product,
  ProductOption,
  Sale,
  SalesCsvParseResult,
} from "./pos-core.js";

export interface PaymentSettings {
  fpsEnabled: boolean;
  fpsId: string;
}

export type { CustomCurrency } from "./pos-core.js";

export interface RegisterSettings {
  currency: string;
  customCurrency: CustomCurrency | null;
  hideAllCategory: boolean;
}

export const PAYMENT_SETTINGS_ID = "payment";
export const STYLING_RECORD_ID = "brand";

export type { LogoMode, StylingSettings } from "./styling-core.js";

export function parsePaymentSettings(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): PaymentSettings {
  const entry =
    records.find((record) => record.id === PAYMENT_SETTINGS_ID) ?? records[0];
  if (!entry) {
    return { fpsEnabled: false, fpsId: "" };
  }
  const fpsEnabled = entry.value.fpsEnabled === true;
  const fpsId =
    typeof entry.value.fpsId === "string" ? entry.value.fpsId.trim() : "";
  return { fpsEnabled, fpsId };
}

export function parseRegisterSettings(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): RegisterSettings {
  const entry =
    records.find((record) => record.id === PAYMENT_SETTINGS_ID) ?? records[0];
  if (!entry) {
    return {
      currency: DEFAULT_CURRENCY,
      customCurrency: null,
      hideAllCategory: false,
    };
  }
  const currency = normalizeCurrencyCode(entry.value.currency);
  const customCurrency =
    currency === CUSTOM_CURRENCY_CODE
      ? normalizeCustomCurrency(entry.value.customCurrency)
      : null;
  const hideAllCategory = entry.value.hideAllCategory === true;
  return { currency, customCurrency, hideAllCategory };
}

export function parseStylingSettings(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): StylingSettings {
  const entry =
    records.find((record) => record.id === STYLING_RECORD_ID) ?? records[0];
  if (!entry) {
    return { ...DEFAULT_STYLING };
  }
  return normalizeStyling(entry.value);
}

export function formatMoney(
  amount: number,
  currency: string = DEFAULT_CURRENCY,
  customCurrency: CustomCurrency | null = null
): string {
  return formatCurrencyAmount(amount, currency, customCurrency);
}

// Checkout extras carried from the Order panel into the sale record.
export interface OrderAdjustments {
  notes?: string;
  discountPercent?: number;
  couponAmount?: number;
}

export function parseCategories(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): Category[] {
  const result: Category[] = [];
  for (const record of records) {
    const name =
      typeof record.value.name === "string"
        ? normalizeCategoryName(record.value.name)
        : "";
    if (name !== "") {
      result.push({ id: record.id, name });
    }
  }
  return result;
}

export function parseProducts(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): Product[] {
  const result: Product[] = [];
  for (const record of records) {
    const name =
      typeof record.value.name === "string" ? record.value.name.trim() : "";
    const price =
      typeof record.value.price === "number" &&
      Number.isFinite(record.value.price)
        ? roundMoney(record.value.price)
        : 0;
    const category =
      typeof record.value.category === "string"
        ? normalizeCategoryName(record.value.category)
        : "";
    const optionsEnabled = record.value.optionsEnabled === true;
    const options =
      typeof record.value.optionsJson === "string"
        ? parseProductOptionsJson(record.value.optionsJson)
        : [];
    if (name !== "") {
      result.push({
        category,
        id: record.id,
        name,
        options,
        optionsEnabled,
        price,
      });
    }
  }
  return result;
}

export function parseOrderLinesJson(raw: string): OrderLine[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const lines: OrderLine[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null) {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const productId =
        typeof record.productId === "string" ? record.productId : "";
      const name = typeof record.name === "string" ? record.name : "";
      const price =
        typeof record.price === "number" && Number.isFinite(record.price)
          ? roundMoney(record.price)
          : 0;
      const qty =
        typeof record.qty === "number" && Number.isFinite(record.qty)
          ? Math.max(0, Math.round(record.qty))
          : 0;
      const optionId =
        typeof record.optionId === "string" ? record.optionId.trim() : "";
      const optionDescription =
        typeof record.optionDescription === "string"
          ? record.optionDescription.trim()
          : "";
      const optionColor =
        typeof record.optionColor === "string"
          ? normalizeOptionColor(record.optionColor)
          : "";
      const lineKey =
        typeof record.lineKey === "string" && record.lineKey.trim() !== ""
          ? record.lineKey.trim()
          : makeOrderLineKey(productId, optionId);

      if (name !== "" && qty > 0) {
        const line: OrderLine = { lineKey, name, price, productId, qty };
        if (optionDescription !== "") {
          line.optionId = optionId || optionDescription;
          line.optionDescription = optionDescription;
          if (optionColor !== "") {
            line.optionColor = optionColor;
          }
        }
        lines.push(line);
      }
    }
    return lines;
  } catch {
    return [];
  }
}

export function parseSales(
  records: ReadonlyArray<{ id: string; value: AppRecord }>
): Sale[] {
  const result: Sale[] = [];
  for (const record of records) {
    const orderNumber =
      typeof record.value.orderNumber === "number" &&
      Number.isFinite(record.value.orderNumber)
        ? Math.round(record.value.orderNumber)
        : 0;
    const createdAt =
      typeof record.value.createdAt === "string" ? record.value.createdAt : "";
    const cashier =
      typeof record.value.cashier === "string" ? record.value.cashier : "";
    const itemCount =
      typeof record.value.itemCount === "number" &&
      Number.isFinite(record.value.itemCount)
        ? Math.round(record.value.itemCount)
        : 0;
    const total =
      typeof record.value.total === "number" &&
      Number.isFinite(record.value.total)
        ? roundMoney(record.value.total)
        : 0;
    const itemsSummary =
      typeof record.value.itemsSummary === "string"
        ? record.value.itemsSummary
        : "";
    const itemsJson =
      typeof record.value.itemsJson === "string" ? record.value.itemsJson : "[]";
    const subtotal =
      typeof record.value.subtotal === "number" &&
      Number.isFinite(record.value.subtotal)
        ? roundMoney(record.value.subtotal)
        : undefined;
    const discountPercent =
      typeof record.value.discountPercent === "number" &&
      Number.isFinite(record.value.discountPercent)
        ? record.value.discountPercent
        : undefined;
    const couponAmount =
      typeof record.value.couponAmount === "number" &&
      Number.isFinite(record.value.couponAmount)
        ? record.value.couponAmount
        : undefined;
    const notes =
      typeof record.value.notes === "string" ? record.value.notes : undefined;
    const rawDeviceTag = (record.value as { deviceTag?: unknown }).deviceTag;
    const deviceTag =
      typeof rawDeviceTag === "string" && rawDeviceTag.trim() !== ""
        ? rawDeviceTag.trim()
        : undefined;
    result.push({
      cashier,
      createdAt,
      deviceTag,
      id: record.id,
      itemCount,
      items: parseOrderLinesJson(itemsJson),
      itemsSummary,
      orderNumber,
      subtotal,
      discountPercent,
      couponAmount,
      notes,
      total,
    });
  }
  return result.sort((left, right) => {
    if (right.createdAt !== left.createdAt) {
      return right.createdAt.localeCompare(left.createdAt);
    }
    return right.orderNumber - left.orderNumber;
  });
}
