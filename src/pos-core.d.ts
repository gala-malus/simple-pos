export interface Category {
  id: string;
  name: string;
}

export interface ProductOption {
  id: string;
  description: string;
  color: string;
  priceAdd: number;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  optionsEnabled: boolean;
  options: ProductOption[];
}

export const ALL_CATEGORIES: "__all__";
export const UNCATEGORIZED: "__uncategorized__";

export interface OrderLine {
  lineKey?: string;
  productId: string;
  name: string;
  price: number;
  qty: number;
  optionId?: string;
  optionDescription?: string;
  optionColor?: string;
}

export interface Sale {
  id: string;
  orderNumber: number;
  deviceTag?: string;
  createdAt: string;
  cashier: string;
  itemCount: number;
  total: number;
  itemsSummary: string;
  items: OrderLine[];
  subtotal?: number;
  discountPercent?: number;
  couponAmount?: number;
  notes?: string;
}

export interface CurrencyInfo {
  code: string;
  symbol: string;
  label: string;
  decimals: number;
  customCode?: string;
}

export interface CustomCurrency {
  code: string;
  symbol: string;
  decimals: number;
}

export const DEFAULT_CURRENCY: "USD";
export const CUSTOM_CURRENCY_CODE: "CUSTOM";
export const SUPPORTED_CURRENCIES: readonly CurrencyInfo[];

export function normalizeCurrencyCode(raw: unknown): string;
export function normalizeCustomCurrency(value: unknown): CustomCurrency | null;
export function registerCustomCurrency(custom: unknown): CustomCurrency | null;
export function getCustomCurrency(): CustomCurrency | null;
export function buildCustomCurrencyInfo(custom: unknown): CurrencyInfo | null;
export function getCurrencyInfo(
  currencyCode?: string,
  customCurrency?: unknown
): CurrencyInfo;
export function formatCurrencyAmount(
  amount: number,
  currencyCode?: string,
  customCurrency?: unknown
): string;
export function roundMoney(amount: number): number;
export function parseDiscountPercentInput(raw: string): number | null;
export function parseCouponAmountInput(raw: string): number | null;
export function applyOrderAdjustments(
  total: number,
  discountPercent?: number,
  couponAmount?: number
): number;
export function parsePriceInput(raw: string): number | null;
export function normalizeOptionColor(raw: string): string;
export function normalizeOptionPriceAdd(raw: unknown): number;
export function parseOptionPriceAddInput(raw: string): number | null;
export function getEffectiveUnitPrice(
  basePrice: number,
  option?: Pick<ProductOption, "priceAdd"> | null
): number;
export function normalizeProductOptions(rawOptions: unknown): ProductOption[];
export function parseProductOptionsJson(raw: string): ProductOption[];
export function serializeProductOptions(
  options: readonly ProductOption[]
): string;
export function hasActiveOptions(
  product: Pick<Product, "optionsEnabled" | "options"> | null | undefined
): boolean;
export function makeOrderLineKey(productId: string, optionId?: string): string;
export function getOrderLineKey(
  line: Pick<OrderLine, "lineKey" | "productId" | "optionId">
): string;
export function buildOrderLines(
  products: readonly Product[],
  quantities: Readonly<Record<string, number>>
): OrderLine[];
export function calculateOrderTotal(lines: readonly OrderLine[]): number;
export function calculateItemCount(lines: readonly OrderLine[]): number;
export function formatOrderLineLabel(
  line: Pick<OrderLine, "name" | "optionDescription">
): string;
export function formatItemsSummary(lines: readonly OrderLine[]): string;
export function updateOrderLinesQuantity(
  lines: readonly OrderLine[],
  targetKey: string,
  nextQty: number
): OrderLine[];
export function addProductToOrderLines(
  lines: readonly OrderLine[],
  product: Product,
  option?: ProductOption | null
): OrderLine[];
export function buildSaleLineFields(lines: readonly OrderLine[]): {
  itemCount: number;
  itemsJson: string;
  itemsSummary: string;
  total: number;
};
export function getNextOrderNumber(sales: readonly Sale[]): number;
export function deviceTagFromId(deviceId: string): string;
export function formatOrderNumber(sale: Pick<Sale, "orderNumber" | "deviceTag"> & { id?: string }): string;
export function getMoveAnchor(
  ids: readonly string[],
  index: number,
  direction: "up" | "down"
): { moved: boolean; afterId: string | null };
export function escapeCsvCell(value: string | number): string;
export function formatSaleDateParts(isoString: string): {
  date: string;
  time: string;
  display: string;
};
export function buildSalesCsv(sales: readonly Sale[]): string;
export function normalizeCategoryName(raw: string): string;
export function categoryExists(
  categories: readonly Category[],
  candidate: string
): boolean;
export function collectCategoryNames(
  categories: readonly Category[],
  products: readonly Product[]
): string[];
export function filterProductsByCategory(
  products: readonly Product[],
  selectedCategory: string
): Product[];
export interface ImportedMenuItem {
  name: string;
  price: number;
  category: string;
  optionsEnabled: boolean;
  options: ProductOption[];
}

export interface MenuCsvParseError {
  row: number;
  message: string;
}

export interface MenuCsvParseResult {
  items: ImportedMenuItem[];
  errors: MenuCsvParseError[];
}

export function buildExportFilename(now?: Date): string;
export function buildMenuExportFilename(now?: Date): string;
export function formatOptionsForCsv(options: readonly ProductOption[]): string;
export function parseOptionsFromCsv(raw: string): ProductOption[];
export function buildMenuCsv(products: readonly Product[]): string;
export interface ImportedSale {
  orderNumber: number | null;
  createdAt: string;
  cashier: string;
  itemCount: number;
  total: number;
  itemsSummary: string;
  itemsJson: string;
  items: OrderLine[];
}

export interface SalesCsvParseResult {
  sales: ImportedSale[];
  errors: MenuCsvParseError[];
}

export function parseCsvRows(text: string): string[][];
export function parseMenuCsv(text: string): MenuCsvParseResult;
export function parseItemsSummaryToLines(
  summary: string,
  products?: readonly Product[],
  totalHint?: number | null
): OrderLine[];
export function parseSalesCsv(
  text: string,
  products?: readonly Product[],
  defaultCashier?: string,
  now?: Date
): SalesCsvParseResult;
