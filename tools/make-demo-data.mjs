// Deterministic demo-data generator for Simple POS.
//   node tools/make-demo-data.mjs            -> tools/demo/sample-menu.csv + sample-sales.csv
//   node tools/make-demo-data.mjs --days 45  -> shorter history
//
// Outputs are regenerated relative to "today" so the history always looks
// current. Prices/quantities are currency-agnostic (no $ signs in the menu).
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "demo");

// ---- seeded RNG (mulberry32) -------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261228);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
// weighted pick: [[value, weight], ...]
function wpick(pairs) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}
const round2 = (n) => Math.round(n * 100) / 100;

// ---- menu ---------------------------------------------------------------------
// options: array of {name, add, color} -> rendered "Name (+add) (#hex)"
const MILK = [
  { name: "Whole milk", add: 0, color: "#f4f1ea" },
  { name: "Oat milk", add: 3, color: "#c9a87c" },
  { name: "Almond milk", add: 3, color: "#d9c7a7" },
  { name: "Soy milk", add: 2, color: "#e8e0cf" },
];
const TEMP = [
  { name: "Hot", add: 0, color: "#b5651d" },
  { name: "Iced", add: 0, color: "#4a90d9" },
];
const menu = [
  // [category, name, price, options]
  ["Espresso Bar", "Espresso", 24, null],
  ["Espresso Bar", "Cortado", 27, null],
  ["Espresso Bar", "Flat White", 31, MILK],
  ["Espresso Bar", "Latte", 32, MILK],
  ["Espresso Bar", "Cappuccino", 32, MILK],
  ["Espresso Bar", "Mocha", 37, MILK],
  ["Espresso Bar", "Caramel Latte", 38, MILK],
  ["Brewed & Filter", "Batch Brew", 20, null],
  ["Brewed & Filter", "Pour Over", 39, TEMP],
  ["Brewed & Filter", "Cold Brew", 31, TEMP],
  ["Not Coffee", "Green Tea Latte", 34, TEMP],
  ["Not Coffee", "Hot Chocolate", 31, null],
  ["Not Coffee", "Spiced Chai", 32, MILK],
  ["Not Coffee", "Fresh Orange Juice", 29, null],
  ["Bakery", "Butter Croissant", 22, null],
  ["Bakery", "Almond Croissant", 27, null],
  ["Bakery", "Banana Bread Slice", 21, null],
  ["Bakery", "Sourdough Toast & Jam", 19, null],
  ["Bakery", "Cinnamon Roll", 25, null],
  ["Retail Beans", "House Blend 250g", 180, null],
  ["Retail Beans", "Single Origin 250g", 225, null],
  ["Retail Beans", "Cold Brew Bottle 1L", 95, null],
];

const optionLabel = (o) =>
  ` ${o.name}` + (o.add ? ` (+${o.add})` : "") + (o.color ? ` (${o.color})` : "");

const csvEscape = (s) => (/[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

const menuRows = [["name", "price", "category", "options"].join(",")];
const productIndex = []; // {name, price, options, weight}
for (const [category, name, price, options] of menu) {
  const optCell = options ? options.map(optionLabel).join(" | ") : "";
  menuRows.push([name, price.toFixed(2), category, optCell].map(csvEscape).join(","));
  productIndex.push({
    name,
    price,
    options: options ?? [],
    weight: category === "Espresso Bar" ? 10
      : category === "Brewed & Filter" ? 5
      : category === "Not Coffee" ? 4
      : category === "Bakery" ? 5
      : 0.8, // Retail Beans: rare
  });
}

const unitPrice = (p, opt) => p.price + (opt ? opt.add : 0);

// ---- sales --------------------------------------------------------------------
const DAYS = (() => {
  const i = process.argv.indexOf("--days");
  return i !== -1 ? Number(process.argv[i + 1]) || 56 : 56;
})();

const CASHIERS = ["Ava", "Marco", "Priya", "Sam"];
// hourly traffic weights (shop 07:00-18:00): morning peak, lunch bump, afternoon
const HOUR_W = [
  [7, 3], [8, 7], [9, 8], [10, 6], [11, 5], [12, 7], [13, 6],
  [14, 4], [15, 5], [16, 5], [17, 3], [18, 2],
];

function makeSale(date) {
  const orderNo = ++orderCounter;
  const nLines = wpick([[1, 3], [2, 6], [3, 4], [4, 1.5]]);
  const lines = [];
  const used = new Set();
  for (let i = 0; i < nLines; i += 1) {
    const p = wpick(productIndex.map((p) => [p, p.weight]));
    const key = p.name;
    if (used.has(key) && rand() < 0.7) continue; // mostly distinct lines
    used.add(key);
    const opt = p.options && rand() < 0.55 ? pick(p.options) : null;
    const qty = opt ? 1 : wpick([[1, 6], [2, 2.5], [3, 0.7]]);
    lines.push({ product: p, opt, qty });
  }
  if (lines.length === 0) lines.push({ product: productIndex[3], opt: null, qty: 1 });

  const hour = wpick(HOUR_W);
  const minute = Math.floor(rand() * 60);
  const [h, m, s] = [hour, minute, Math.floor(rand() * 60)].map((n) => String(n).padStart(2, "0"));

  const summary = lines
    .map(
      (l) =>
        `${l.qty} x ${l.product.name}` +
        (l.opt ? ` (${l.opt.name})` : "")
    )
    .join(", ");
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const total = round2(
    lines.reduce((t, l) => t + unitPrice(l.product, l.opt) * l.qty, 0)
  );

  return [String(orderNo), date, `${h}:${m}:${s}`, pick(CASHIERS), csvEscape(summary), String(count), total.toFixed(2)];
}

let orderCounter = 0;
const saleRows = [["order #", "date", "time", "cashier", "items", "item count", "total"].join(",")];
let ordersTotal = 0;
let revenueTotal = 0;

const today = new Date();
for (let d = DAYS - 1; d >= 0; d -= 1) {
  const day = new Date(today);
  day.setDate(today.getDate() - d);
  const dow = day.getDay(); // 0 Sun .. 6 Sat
  const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  // quieter Mondays, busier Fri-Sun
  const dayFactor = dow === 1 ? 0.65 : dow === 0 || dow === 6 ? 1.3 : dow === 5 ? 1.15 : 1;
  const nOrders = Math.max(3, Math.round((9 + rand() * 7) * dayFactor));
  for (let o = 0; o < nOrders; o += 1) {
    saleRows.push(makeSale(dateStr).join(","));
    ordersTotal += 1;
    revenueTotal += Number(saleRows[saleRows.length - 1].match(/,(\d+\.\d{2})$/)[1]);
  }
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "sample-menu.csv"), menuRows.join("\n") + "\n");
writeFileSync(join(outDir, "sample-sales.csv"), saleRows.join("\n") + "\n");
console.log(
  `menu items: ${menu.length}; days: ${DAYS}; orders: ${ordersTotal}; revenue: ${round2(revenueTotal)}`
);
