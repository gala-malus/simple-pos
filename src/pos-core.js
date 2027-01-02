import { getBrandSlug } from "./brand.js";

export const DEFAULT_CURRENCY = "USD";

export const SUPPORTED_CURRENCIES = Object.freeze([
  { code: "HKD", decimals: 2, label: "HKD — Hong Kong Dollar (HK$)", symbol: "HK$" },
  { code: "USD", decimals: 2, label: "USD — US Dollar ($)", symbol: "$" },
  { code: "EUR", decimals: 2, label: "EUR — Euro (€)", symbol: "€" },
  { code: "GBP", decimals: 2, label: "GBP — British Pound (£)", symbol: "£" },
  { code: "JPY", decimals: 0, label: "JPY — Japanese Yen (¥)", symbol: "¥" },
  { code: "CNY", decimals: 2, label: "CNY — Chinese Yuan (CN¥)", symbol: "CN¥" },
  { code: "TWD", decimals: 0, label: "TWD — New Taiwan Dollar (NT$)", symbol: "NT$" },
  { code: "SGD", decimals: 2, label: "SGD — Singapore Dollar (S$)", symbol: "S$" },
  { code: "AUD", decimals: 2, label: "AUD — Australian Dollar (A$)", symbol: "A$" },
  { code: "NZD", decimals: 2, label: "NZD — New Zealand Dollar (NZ$)", symbol: "NZ$" },
  { code: "CAD", decimals: 2, label: "CAD — Canadian Dollar (CA$)", symbol: "CA$" },
  { code: "KRW", decimals: 0, label: "KRW — South Korean Won (₩)", symbol: "₩" },
  { code: "MYR", decimals: 2, label: "MYR — Malaysian Ringgit (RM)", symbol: "RM" },
  { code: "THB", decimals: 2, label: "THB — Thai Baht (฿)", symbol: "฿" },
]);

const CURRENCY_BY_CODE = new Map(
  SUPPORTED_CURRENCIES.map((entry) => [entry.code, entry])
);

export const CUSTOM_CURRENCY_CODE = "CUSTOM";

const CUSTOM_CODE_PATTERN = /^[A-Za-z0-9]{1,6}$/;

// Validates { code, symbol, decimals } for a user-defined currency.
// Returns null when the shape is unusable (missing/oversized code or symbol).
export function normalizeCustomCurrency(value) {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const code = String(value.code ?? "").trim().toUpperCase();
  const symbol = String(value.symbol ?? "").trim();
  if (
    code === "" ||
    !CUSTOM_CODE_PATTERN.test(code) ||
    symbol === "" ||
    symbol.length > 8
  ) {
    return null;
  }
  const rawDecimals = Number(value.decimals);
  const decimals = [0, 1, 2].includes(rawDecimals) ? rawDecimals : 2;
  return { code, decimals, symbol };
}

// Registry for the app-wide custom currency. The currency travels through the
// UI as a plain string code, so the custom definition is registered once from
// the stored settings and every formatter can resolve it by code.
let registeredCustomCurrency = null;

export function registerCustomCurrency(custom) {
  registeredCustomCurrency = normalizeCustomCurrency(custom);
  return registeredCustomCurrency;
}

export function getCustomCurrency() {
  return registeredCustomCurrency;
}

// Builds the CurrencyInfo for a custom currency definition (null if invalid).
export function buildCustomCurrencyInfo(custom) {
  const clean = normalizeCustomCurrency(custom);
  if (!clean) {
    return null;
  }
  return {
    code: CUSTOM_CURRENCY_CODE,
    customCode: clean.code,
    decimals: clean.decimals,
    label: `${clean.code} — Custom currency (${clean.symbol})`,
    symbol: clean.symbol,
  };
}

export function normalizeCurrencyCode(raw) {
  const code = String(raw ?? "").trim().toUpperCase();
  return CURRENCY_BY_CODE.has(code) || code === CUSTOM_CURRENCY_CODE
    ? code
    : DEFAULT_CURRENCY;
}

export function getCurrencyInfo(currencyCode, customCurrency = null) {
  const code = normalizeCurrencyCode(currencyCode);
  if (code === CUSTOM_CURRENCY_CODE) {
    return (
      buildCustomCurrencyInfo(customCurrency ?? registeredCustomCurrency) ??
      CURRENCY_BY_CODE.get(DEFAULT_CURRENCY)
    );
  }
  return CURRENCY_BY_CODE.get(code) ?? CURRENCY_BY_CODE.get(DEFAULT_CURRENCY);
}

export function formatCurrencyAmount(
  amount,
  currencyCode = DEFAULT_CURRENCY,
  customCurrency = null
) {
  const info = getCurrencyInfo(currencyCode, customCurrency);
  const safe = Number.isFinite(amount) ? roundMoney(amount) : 0;
  const formattedNumber = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: info.decimals,
    minimumFractionDigits: info.decimals,
  }).format(Math.abs(safe));
  const prefix = safe < 0 ? "-" : "";
  return `${prefix}${info.symbol}${formattedNumber}`;
}

export function roundMoney(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function parseDiscountPercentInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return roundMoney(value);
}

export function parseCouponAmountInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 999_999.99) {
    return null;
  }
  return roundMoney(value);
}

// Global cart adjustments: percentage discount applied to the subtotal first,
// then a static coupon amount deducted from the remainder. Never below zero.
export function applyOrderAdjustments(
  total,
  discountPercent = 0,
  couponAmount = 0
) {
  const base = roundMoney(total);
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const coupon = Math.max(0, Number(couponAmount) || 0);
  const afterDiscount = roundMoney((base * (100 - pct)) / 100);
  return Math.max(0, roundMoney(afterDiscount - coupon));
}

export function parsePriceInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 999_999.99) {
    return null;
  }
  return roundMoney(value);
}

export function normalizeOptionColor(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return "";
  }
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return "";
}

export function normalizeOptionPriceAdd(raw) {
  if (raw === null || raw === undefined || raw === "") {
    return 0;
  }
  const value = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(value) || value <= 0 || value > 999_999.99) {
    return 0;
  }
  return roundMoney(value);
}

export function parseOptionPriceAddInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    return 0;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 999_999.99) {
    return null;
  }
  return roundMoney(value);
}

export function getEffectiveUnitPrice(basePrice, option = null) {
  const safeBase =
    typeof basePrice === "number" && Number.isFinite(basePrice)
      ? basePrice
      : 0;
  const addOn = option ? normalizeOptionPriceAdd(option.priceAdd) : 0;
  return roundMoney(safeBase + addOn);
}

export function normalizeProductOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) {
    return [];
  }
  const result = [];
  const seenIds = new Set();
  for (let index = 0; index < rawOptions.length; index += 1) {
    const entry = rawOptions[index];
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const description = String(entry.description ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (description === "") {
      continue;
    }
    const color = normalizeOptionColor(entry.color ?? "");
    const priceAdd = normalizeOptionPriceAdd(entry.priceAdd);
    const rawId = typeof entry.id === "string" ? entry.id.trim() : "";
    let id = rawId !== "" ? rawId : `opt-${String(index + 1)}`;
    while (seenIds.has(id)) {
      id = `${id}-${String(result.length + 1)}`;
    }
    seenIds.add(id);
    result.push({ color, description, id, priceAdd });
  }
  return result;
}

export function parseProductOptionsJson(raw) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return normalizeProductOptions(parsed);
  } catch {
    return [];
  }
}

export function serializeProductOptions(options) {
  const clean = normalizeProductOptions(options);
  return clean.length === 0 ? "" : JSON.stringify(clean);
}

export function hasActiveOptions(product) {
  return (
    Boolean(product?.optionsEnabled) &&
    Array.isArray(product?.options) &&
    product.options.length > 0
  );
}

export function makeOrderLineKey(productId, optionId = "") {
  const cleanOptionId = String(optionId ?? "").trim();
  return cleanOptionId !== "" ? `${productId}::${cleanOptionId}` : productId;
}

export function getOrderLineKey(line) {
  if (typeof line?.lineKey === "string" && line.lineKey.trim() !== "") {
    return line.lineKey;
  }
  return makeOrderLineKey(line?.productId ?? "", line?.optionId ?? "");
}

export function buildOrderLines(products, quantities) {
  const lines = [];
  for (const product of products) {
    const plainQty = quantities[product.id] ?? 0;
    if (plainQty > 0) {
      lines.push({
        lineKey: product.id,
        name: product.name,
        price: product.price,
        productId: product.id,
        qty: plainQty,
      });
    }
    const options = Array.isArray(product.options) ? product.options : [];
    for (const option of options) {
      const key = makeOrderLineKey(product.id, option.id);
      const optQty = quantities[key] ?? 0;
      if (optQty > 0) {
        lines.push({
          lineKey: key,
          name: product.name,
          optionColor: option.color || "",
          optionDescription: option.description,
          optionId: option.id,
          price: getEffectiveUnitPrice(product.price, option),
          productId: product.id,
          qty: optQty,
        });
      }
    }
  }
  return lines;
}

export function calculateOrderTotal(lines) {
  let sum = 0;
  for (const line of lines) {
    sum += line.price * line.qty;
  }
  return roundMoney(sum);
}

export function calculateItemCount(lines) {
  let count = 0;
  for (const line of lines) {
    count += line.qty;
  }
  return count;
}

export function formatOrderLineLabel(line) {
  const optionDesc = String(line?.optionDescription ?? "").trim();
  return optionDesc !== "" ? `${line.name} (${optionDesc})` : line.name;
}

export function formatItemsSummary(lines) {
  return lines
    .map((line) => `${String(line.qty)}x ${formatOrderLineLabel(line)}`)
    .join(", ");
}

export function updateOrderLinesQuantity(lines, targetKey, nextQty) {
  const safeQty = Math.round(nextQty);
  if (safeQty <= 0) {
    return lines.filter((line) => getOrderLineKey(line) !== targetKey);
  }
  return lines.map((line) =>
    getOrderLineKey(line) === targetKey ? { ...line, qty: safeQty } : line
  );
}

export function addProductToOrderLines(lines, product, option = null) {
  const optionId = option ? String(option.id ?? "").trim() : "";
  const optionDescription = option
    ? String(option.description ?? "").trim()
    : "";
  const optionColor = option ? normalizeOptionColor(option.color ?? "") : "";
  const targetKey = makeOrderLineKey(product.id, optionId);

  const existing = lines.find((line) => getOrderLineKey(line) === targetKey);
  if (existing) {
    return lines.map((line) =>
      getOrderLineKey(line) === targetKey
        ? { ...line, qty: line.qty + 1 }
        : line
    );
  }

  const nextLine = {
    lineKey: targetKey,
    name: product.name,
    price: getEffectiveUnitPrice(product.price, option),
    productId: product.id,
    qty: 1,
  };
  if (optionId !== "" && optionDescription !== "") {
    nextLine.optionId = optionId;
    nextLine.optionDescription = optionDescription;
    if (optionColor !== "") {
      nextLine.optionColor = optionColor;
    }
  }
  return [...lines, nextLine];
}

export function buildSaleLineFields(lines) {
  return {
    itemCount: calculateItemCount(lines),
    itemsJson: JSON.stringify(lines),
    itemsSummary: formatItemsSummary(lines),
    total: calculateOrderTotal(lines),
  };
}

export function getNextOrderNumber(sales) {
  let maxNumber = 0;
  for (const sale of sales) {
    if (sale.orderNumber > maxNumber) {
      maxNumber = sale.orderNumber;
    }
  }
  return maxNumber + 1;
}

// Human-readable device tag derived from the device id: stable, 4 chars,
// ambiguity-free alphabet (no I/L/O/0/1). Two devices never share a tag in
// practice, so per-device order numbers stay globally distinguishable.
export function deviceTagFromId(deviceId) {
  const raw = String(deviceId ?? "");
  if (raw === "") return "";
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let tag = "";
  for (let i = 0; i < 4; i += 1) {
    tag += alphabet[hash % alphabet.length];
    hash = Math.floor(hash / alphabet.length);
  }
  return tag;
}

// Order label for display: "KX7Q-42" when the sale carries a device tag,
// plain "42" for legacy sales, and the sale id as a last resort.
export function formatOrderNumber(sale) {
  const num = sale?.orderNumber;
  if (num === null || num === undefined || num === "") {
    return String(sale?.id ?? "");
  }
  const tag = sale?.deviceTag ? String(sale.deviceTag) : "";
  return tag !== "" ? `${tag}-${String(num)}` : String(num);
}

export function getMoveAnchor(ids, index, direction) {
  if (index < 0 || index >= ids.length) {
    return { afterId: null, moved: false };
  }
  if (direction === "up") {
    if (index === 0) {
      return { afterId: null, moved: false };
    }
    return {
      afterId: index === 1 ? null : (ids[index - 2] ?? null),
      moved: true,
    };
  }
  if (index >= ids.length - 1) {
    return { afterId: null, moved: false };
  }
  return {
    afterId: ids[index + 1] ?? null,
    moved: true,
  };
}

export function escapeCsvCell(value) {
  const text = String(value);
  if (
    text.includes(",") ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r")
  ) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function formatSaleDateParts(isoString) {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: isoString, display: isoString, time: "" };
  }
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  const hours = String(parsed.getHours()).padStart(2, "0");
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  const seconds = String(parsed.getSeconds()).padStart(2, "0");
  return {
    date: `${String(year)}-${month}-${day}`,
    display: parsed.toLocaleString(undefined, {
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      month: "short",
    }),
    time: `${hours}:${minutes}:${seconds}`,
  };
}

export function buildSalesCsv(sales) {
  const header = [
    "Order #",
    "Date",
    "Time",
    "Cashier",
    "Items",
    "Item Count",
    "Total",
    "Device",
  ];
  const rows = sales.map((sale) => {
    const parts = formatSaleDateParts(sale.createdAt);
    return [
      sale.orderNumber,
      parts.date,
      parts.time,
      sale.cashier,
      sale.itemsSummary,
      sale.itemCount,
      sale.total.toFixed(2),
      sale.deviceTag ?? "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });
  return [header.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

export const ALL_CATEGORIES = "__all__";
export const UNCATEGORIZED = "__uncategorized__";

export function normalizeCategoryName(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

export function categoryExists(categories, candidate) {
  const target = normalizeCategoryName(candidate).toLowerCase();
  if (target === "") {
    return false;
  }
  return categories.some(
    (category) => normalizeCategoryName(category.name).toLowerCase() === target
  );
}

export function collectCategoryNames(categories, products) {
  const names = [];
  const seen = new Set();
  for (const category of categories) {
    const clean = normalizeCategoryName(category.name);
    if (clean !== "" && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      names.push(clean);
    }
  }
  for (const product of products) {
    const clean = normalizeCategoryName(product.category ?? "");
    if (clean !== "" && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      names.push(clean);
    }
  }
  return names;
}

export function filterProductsByCategory(products, selectedCategory) {
  if (!selectedCategory || selectedCategory === ALL_CATEGORIES) {
    return [...products];
  }
  if (selectedCategory === UNCATEGORIZED) {
    return products.filter(
      (product) => normalizeCategoryName(product.category ?? "") === ""
    );
  }
  const target = normalizeCategoryName(selectedCategory).toLowerCase();
  return products.filter(
    (product) =>
      normalizeCategoryName(product.category ?? "").toLowerCase() === target
  );
}

export function buildExportFilename(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${getBrandSlug()}-sales-${String(year)}-${month}-${day}.csv`;
}

export function buildMenuExportFilename(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${getBrandSlug()}-menu-${String(year)}-${month}-${day}.csv`;
}

export function formatOptionsForCsv(options) {
  const clean = normalizeProductOptions(options);
  return clean
    .map((opt) => {
      const segments = [opt.description];
      if (opt.priceAdd > 0) {
        segments.push(`(+${opt.priceAdd.toFixed(2)})`);
      }
      if (opt.color !== "") {
        segments.push(`(${opt.color})`);
      }
      return segments.join(" ");
    })
    .join(" | ");
}

function parseOptionPriceToken(rawToken) {
  const token = String(rawToken ?? "").trim();
  if (token === "") {
    return null;
  }
  // Matches: +1.50, +.50, +$1.50, +HK$10, $+1.50, HK$+10, +1,000.50, +1.50€, +10 HKD
  const plusFirst =
    /^\+\s*(?:[A-Za-z]{0,3}\s*[$€£¥₩฿]|[A-Za-z]{1,3}\s*)?((?:\.[0-9]+|[0-9][0-9,]*(?:\.[0-9]+)?))(?:\s*(?:[$€£¥₩฿]|[A-Za-z]{1,3}))?$/.exec(
      token
    );
  if (plusFirst) {
    return normalizeOptionPriceAdd(plusFirst[1].replaceAll(",", ""));
  }
  const currencyFirst =
    /^(?:[A-Za-z]{0,3}\s*[$€£¥₩฿]|[A-Za-z]{1,3}\s*)\+\s*((?:\.[0-9]+|[0-9][0-9,]*(?:\.[0-9]+)?))(?:\s*(?:[$€£¥₩฿]|[A-Za-z]{1,3}))?$/.exec(
      token
    );
  if (currencyFirst) {
    return normalizeOptionPriceAdd(currencyFirst[1].replaceAll(",", ""));
  }
  return null;
}

export function parseOptionsFromCsv(raw) {
  const text = String(raw ?? "").trim();
  if (text === "") {
    return [];
  }
  const parts = text
    .split("|")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  const draft = [];
  for (let i = 0; i < parts.length; i += 1) {
    let remaining = parts[i].trim();
    let color = "";
    let priceAdd = 0;

    // Peel trailing optional metadata in parentheses or bare +amount tokens, in any order:
    // e.g. "Oat milk (+1.50) (#4a7c59)", "Oat milk (#4a7c59, +1.50)", "Oat milk +$1.50"
    let matchedToken = true;
    while (matchedToken) {
      matchedToken = false;

      // Trailing parenthesized group: (#hex), (+1.50), (+1.50, #hex), (#hex +1.50), etc.
      const parenMatch = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(remaining);
      if (parenMatch) {
        const inner = parenMatch[2].trim();
        const subTokens = inner
          .split(/;\s*|,\s*(?=[+#])|,\s+(?=[A-Za-z$€£¥₩฿])|\s+(?=[+#])/)
          .map((t) => t.trim())
          .filter((t) => t !== "");
        if (subTokens.length > 0) {
          let nextColor = color;
          let nextPrice = priceAdd;
          let allRecognized = true;
          for (const sub of subTokens) {
            if (/^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(sub) && nextColor === "") {
              nextColor = normalizeOptionColor(sub);
            } else {
              const parsedPrice = parseOptionPriceToken(sub);
              if (parsedPrice !== null && nextPrice === 0) {
                nextPrice = parsedPrice;
              } else {
                allRecognized = false;
                break;
              }
            }
          }
          if (allRecognized) {
            color = nextColor;
            priceAdd = nextPrice;
            remaining = parenMatch[1].trim();
            matchedToken = true;
            continue;
          }
        }
      }

      // Trailing bare +amount token without parentheses: e.g. "Oat milk +1.50" or "Oat milk +HK$10"
      if (priceAdd === 0) {
        const barePriceMatch =
          /^(.*?)\s+(\+\s*(?:[A-Za-z]{0,3}\s*[$€£¥₩฿]|[A-Za-z]{1,3}\s*)?(?:\.[0-9]+|[0-9][0-9,]*(?:\.[0-9]+)?)(?:\s*[$€£¥₩฿])?)\s*$/.exec(
            remaining
          );
        if (barePriceMatch && barePriceMatch[1].trim() !== "") {
          const parsedPrice = parseOptionPriceToken(barePriceMatch[2]);
          if (parsedPrice !== null) {
            priceAdd = parsedPrice;
            remaining = barePriceMatch[1].trim();
            matchedToken = true;
          }
        }
      }
    }

    if (remaining !== "") {
      draft.push({
        color,
        description: remaining,
        id: `opt-${String(i + 1)}`,
        priceAdd,
      });
    }
  }
  return normalizeProductOptions(draft);
}

export function buildMenuCsv(products) {
  const hasAnyOptions = products.some((product) => hasActiveOptions(product));
  const header = hasAnyOptions
    ? ["Name", "Price", "Category", "Options"]
    : ["Name", "Price", "Category"];
  const rows = products.map((product) => {
    const cells = [
      product.name,
      roundMoney(product.price).toFixed(2),
      normalizeCategoryName(product.category ?? ""),
    ];
    if (hasAnyOptions) {
      cells.push(
        hasActiveOptions(product) ? formatOptionsForCsv(product.options) : ""
      );
    }
    return cells.map(escapeCsvCell).join(",");
  });
  return [header.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

export function parseCsvRows(text) {
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index];
    if (inQuotes) {
      if (ch === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (source[index + 1] === "\n") {
        index += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function parseCsvPriceCell(raw) {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^(?:[A-Za-z]{0,3}\s*[$€£¥₩฿]|RM\s*)/i, "")
    .replaceAll(",", "")
    .trim();
  return parsePriceInput(cleaned);
}

const NAME_HEADERS = new Set(["name", "item", "item name", "product", "title"]);
const PRICE_HEADERS = new Set(["price", "price ($)", "cost", "amount"]);
const CATEGORY_HEADERS = new Set(["category", "group", "type", "section"]);
const OPTIONS_HEADERS = new Set(["options", "option", "choices", "variants"]);

export function parseMenuCsv(text) {
  const rawRows = parseCsvRows(text);
  const nonEmptyRows = [];
  for (let i = 0; i < rawRows.length; i += 1) {
    const cells = rawRows[i];
    if (cells.some((cell) => cell.trim() !== "")) {
      nonEmptyRows.push({ cells, rowNumber: i + 1 });
    }
  }

  if (nonEmptyRows.length === 0) {
    return { errors: [], items: [] };
  }

  const firstNormalized = nonEmptyRows[0].cells.map((cell) =>
    cell.trim().toLowerCase()
  );
  let nameIdx = firstNormalized.findIndex((cell) => NAME_HEADERS.has(cell));
  let priceIdx = firstNormalized.findIndex((cell) => PRICE_HEADERS.has(cell));
  let categoryIdx = firstNormalized.findIndex((cell) =>
    CATEGORY_HEADERS.has(cell)
  );
  let optionsIdx = firstNormalized.findIndex((cell) =>
    OPTIONS_HEADERS.has(cell)
  );

  let startIndex = 0;
  if (
    nameIdx !== -1 ||
    priceIdx !== -1 ||
    categoryIdx !== -1 ||
    optionsIdx !== -1
  ) {
    startIndex = 1;
    if (nameIdx === -1) {
      nameIdx = 0;
    }
    if (priceIdx === -1) {
      priceIdx = nameIdx === 0 ? 1 : 0;
    }
    if (
      optionsIdx === -1 &&
      nameIdx !== 3 &&
      priceIdx !== 3 &&
      categoryIdx !== 3
    ) {
      optionsIdx = 3;
    }
  } else {
    nameIdx = 0;
    priceIdx = 1;
    categoryIdx = 2;
    optionsIdx = 3;
  }

  const items = [];
  const errors = [];

  for (let i = startIndex; i < nonEmptyRows.length; i += 1) {
    const { cells, rowNumber } = nonEmptyRows[i];
    const name = String(cells[nameIdx] ?? "").trim();
    const rawPrice = String(cells[priceIdx] ?? "").trim();
    const category =
      categoryIdx >= 0
        ? normalizeCategoryName(String(cells[categoryIdx] ?? ""))
        : "";
    const options =
      optionsIdx >= 0 ? parseOptionsFromCsv(cells[optionsIdx] ?? "") : [];

    if (name === "") {
      errors.push({ message: "Missing item name.", row: rowNumber });
      continue;
    }
    const price = parseCsvPriceCell(rawPrice);
    if (price === null) {
      errors.push({
        message: `Invalid price "${rawPrice}".`,
        row: rowNumber,
      });
      continue;
    }
    items.push({
      category,
      name,
      options,
      optionsEnabled: options.length > 0,
      price,
    });
  }

  return { errors, items };
}

const SALE_ORDER_HEADERS = new Set([
  "order #",
  "order",
  "order number",
  "order_number",
  "#",
  "id",
]);
const SALE_DATE_HEADERS = new Set([
  "date",
  "created at",
  "createdat",
  "created_at",
  "timestamp",
  "datetime",
  "date/time",
]);
const SALE_TIME_HEADERS = new Set(["time"]);
const SALE_CASHIER_HEADERS = new Set(["cashier", "staff", "seller", "user"]);
const SALE_ITEMS_HEADERS = new Set([
  "items",
  "items summary",
  "item",
  "description",
  "products",
]);
const SALE_QTY_HEADERS = new Set([
  "item count",
  "item_count",
  "qty",
  "quantity",
  "count",
  "units",
]);
const SALE_DEVICE_HEADERS = new Set(["device", "device tag", "terminal"]);
const SALE_TOTAL_HEADERS = new Set([
  "total",
  "amount",
  "revenue",
  "price",
  "subtotal",
]);

function parseSaleTimestamp(dateText, timeText, fallbackIso) {
  const cleanDate = String(dateText ?? "").trim();
  const cleanTime = String(timeText ?? "").trim();
  if (cleanDate === "" && cleanTime === "") {
    return fallbackIso;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const timePart = cleanTime !== "" ? cleanTime : "12:00:00";
    const candidate = new Date(`${cleanDate}T${timePart}`);
    if (!Number.isNaN(candidate.getTime())) {
      return candidate.toISOString();
    }
  }
  const combined =
    cleanDate !== "" && cleanTime !== ""
      ? `${cleanDate} ${cleanTime}`
      : cleanDate || cleanTime;
  const parsed = new Date(combined);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return fallbackIso;
}

export function parseItemsSummaryToLines(
  summary,
  products = [],
  totalHint = null
) {
  const rawParts = String(summary ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");

  if (rawParts.length === 0) {
    return [];
  }

  const productByName = new Map();
  for (const product of products) {
    productByName.set(product.name.trim().toLowerCase(), product);
  }

  const draft = rawParts.map((part, index) => {
    const match = /^(\d+)\s*[x×]\s*(.+)$/i.exec(part);
    const qty = match ? Math.max(1, Number(match[1])) : 1;
    const rawName = (match ? match[2] : part).trim();

    let matched = productByName.get(rawName.toLowerCase());
    let matchedOption = null;
    let optionId = "";
    let optionDescription = "";
    let optionColor = "";

    if (!matched) {
      const optMatch = /^(.*?)\s*\(([^()]+)\)$/.exec(rawName);
      if (optMatch) {
        const baseName = optMatch[1].trim();
        const optDesc = optMatch[2].trim();
        const baseProduct = productByName.get(baseName.toLowerCase());
        if (baseProduct) {
          matched = baseProduct;
          const foundOpt = Array.isArray(baseProduct.options)
            ? baseProduct.options.find(
                (opt) =>
                  opt.description.trim().toLowerCase() === optDesc.toLowerCase()
              )
            : null;
          if (foundOpt) {
            matchedOption = foundOpt;
            optionId = foundOpt.id;
            optionDescription = foundOpt.description;
            optionColor = foundOpt.color || "";
          } else {
            optionId = `imported-opt:${optDesc.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
            optionDescription = optDesc;
          }
        }
      }
    }

    if (matched) {
      const lineKey = makeOrderLineKey(matched.id, optionId);
      const entry = {
        known: true,
        lineKey,
        name: matched.name,
        price: getEffectiveUnitPrice(matched.price, matchedOption),
        productId: matched.id,
        qty,
      };
      if (optionDescription !== "") {
        entry.optionId = optionId;
        entry.optionDescription = optionDescription;
        if (optionColor !== "") {
          entry.optionColor = optionColor;
        }
      }
      return entry;
    }

    const slug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const productId = `imported:${slug || String(index)}`;
    return {
      known: false,
      lineKey: productId,
      name: rawName,
      price: 0,
      productId,
      qty,
    };
  });

  if (totalHint !== null && Number.isFinite(totalHint)) {
    const knownSubtotal = draft.reduce(
      (sum, line) => (line.known ? sum + line.price * line.qty : sum),
      0
    );
    const unknownLines = draft.filter((line) => !line.known);
    const unknownUnits = unknownLines.reduce((sum, line) => sum + line.qty, 0);
    if (unknownUnits > 0) {
      const remaining = Math.max(0, roundMoney(totalHint - knownSubtotal));
      const unitPrice = roundMoney(remaining / unknownUnits);
      for (const line of unknownLines) {
        line.price = unitPrice;
      }
    }
  }

  return draft.map((entry) => {
    const line = {
      lineKey: entry.lineKey,
      name: entry.name,
      price: entry.price,
      productId: entry.productId,
      qty: entry.qty,
    };
    if (entry.optionDescription) {
      line.optionId = entry.optionId;
      line.optionDescription = entry.optionDescription;
      if (entry.optionColor) {
        line.optionColor = entry.optionColor;
      }
    }
    return line;
  });
}

export function parseSalesCsv(
  text,
  products = [],
  defaultCashier = "Imported",
  now = new Date()
) {
  const rawRows = parseCsvRows(text);
  const nonEmptyRows = [];
  for (let i = 0; i < rawRows.length; i += 1) {
    const cells = rawRows[i];
    if (cells.some((cell) => cell.trim() !== "")) {
      nonEmptyRows.push({ cells, rowNumber: i + 1 });
    }
  }

  if (nonEmptyRows.length === 0) {
    return { errors: [], sales: [] };
  }

  const firstNormalized = nonEmptyRows[0].cells.map((cell) =>
    cell.trim().toLowerCase()
  );
  let orderIdx = firstNormalized.findIndex((c) => SALE_ORDER_HEADERS.has(c));
  let dateIdx = firstNormalized.findIndex((c) => SALE_DATE_HEADERS.has(c));
  let timeIdx = firstNormalized.findIndex((c) => SALE_TIME_HEADERS.has(c));
  let cashierIdx = firstNormalized.findIndex((c) =>
    SALE_CASHIER_HEADERS.has(c)
  );
  let itemsIdx = firstNormalized.findIndex((c) => SALE_ITEMS_HEADERS.has(c));
  let qtyIdx = firstNormalized.findIndex((c) => SALE_QTY_HEADERS.has(c));
  let totalIdx = firstNormalized.findIndex((c) => SALE_TOTAL_HEADERS.has(c));
  const deviceIdx = firstNormalized.findIndex((c) =>
    SALE_DEVICE_HEADERS.has(c)
  );

  const hasHeader =
    orderIdx !== -1 ||
    dateIdx !== -1 ||
    itemsIdx !== -1 ||
    totalIdx !== -1 ||
    cashierIdx !== -1;

  let startIndex = 0;
  if (hasHeader) {
    startIndex = 1;
  } else {
    // Default positional layout matches buildSalesCsv:
    // Order #, Date, Time, Cashier, Items, Item Count, Total
    orderIdx = 0;
    dateIdx = 1;
    timeIdx = 2;
    cashierIdx = 3;
    itemsIdx = 4;
    qtyIdx = 5;
    totalIdx = 6;
  }

  const fallbackIso = now.toISOString();
  const sales = [];
  const errors = [];

  for (let i = startIndex; i < nonEmptyRows.length; i += 1) {
    const { cells, rowNumber } = nonEmptyRows[i];
    const rawItems =
      itemsIdx >= 0 ? String(cells[itemsIdx] ?? "").trim() : "";
    if (rawItems === "") {
      errors.push({ message: "Missing items description.", row: rowNumber });
      continue;
    }

    const rawTotal =
      totalIdx >= 0 ? String(cells[totalIdx] ?? "").trim() : "";
    const parsedTotal = rawTotal !== "" ? parseCsvPriceCell(rawTotal) : null;

    const lines = parseItemsSummaryToLines(rawItems, products, parsedTotal);
    const total =
      parsedTotal !== null
        ? parsedTotal
        : lines.length > 0 && lines.some((l) => l.price > 0)
          ? calculateOrderTotal(lines)
          : null;

    if (total === null) {
      errors.push({
        message: `Invalid total "${rawTotal}".`,
        row: rowNumber,
      });
      continue;
    }

    const rawOrder =
      orderIdx >= 0
        ? String(cells[orderIdx] ?? "")
            .trim()
            .replace(/^#/, "")
        : "";
    // Order cell may carry a device tag ("KX7Q-42") from a multi-device
    // export; split it so number stays numeric and the tag survives.
    let parsedDeviceTag = deviceIdx >= 0 ? String(cells[deviceIdx] ?? "").trim().toUpperCase() : "";
    let rawOrderCell = rawOrder;
    if (parsedDeviceTag === "" && /^[A-Z0-9]{2,6}-\d+$/.test(rawOrder)) {
      const sep = rawOrder.indexOf("-");
      parsedDeviceTag = rawOrder.slice(0, sep);
      rawOrderCell = rawOrder.slice(sep + 1);
    }
    const parsedOrderNum =
      rawOrderCell !== "" && /^\d+$/.test(rawOrderCell) ? Number(rawOrderCell) : null;

    const rawQty = qtyIdx >= 0 ? String(cells[qtyIdx] ?? "").trim() : "";
    const parsedQty =
      rawQty !== "" && /^\d+$/.test(rawQty) && Number(rawQty) > 0
        ? Number(rawQty)
        : calculateItemCount(lines) || 1;

    const createdAt = parseSaleTimestamp(
      dateIdx >= 0 ? cells[dateIdx] : "",
      timeIdx >= 0 ? cells[timeIdx] : "",
      fallbackIso
    );

    const cashier =
      cashierIdx >= 0 && String(cells[cashierIdx] ?? "").trim() !== ""
        ? String(cells[cashierIdx]).trim()
        : defaultCashier;

    sales.push({
      cashier,
      createdAt,
      deviceTag: parsedDeviceTag !== "" ? parsedDeviceTag : undefined,
      itemCount: parsedQty,
      items: lines,
      itemsJson: JSON.stringify(lines),
      itemsSummary: rawItems,
      orderNumber: parsedOrderNum,
      total,
    });
  }

  return { errors, sales };
}
