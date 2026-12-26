// Bundled demo dataset for showcasing Simple POS on a fresh install.
//
// The menu is a fixed CSV string; the sales history is generated at runtime
// (deterministic seeded RNG) so the 56-day window always ends "today" no
// matter when the app was built. `tools/make-demo-data.mjs` in the repo
// mirrors this logic for generating standalone CSV files.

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

const MILK_CELL = MILK.map(
  (o) => ` ${o.name}` + (o.add ? ` (+${String(o.add)})` : "") + ` (${o.color})`
).join(" | ");
const TEMP_CELL = TEMP.map(
  (o) => ` ${o.name}` + (o.add ? ` (+${String(o.add)})` : "") + ` (${o.color})`
).join(" | ");

export const DEMO_MENU_CSV = [
  "name,price,category,options",
  "Espresso,24.00,Espresso Bar,",
  "Cortado,27.00,Espresso Bar,",
  `Flat White,31.00,Espresso Bar,${MILK_CELL}`,
  `Latte,32.00,Espresso Bar,${MILK_CELL}`,
  `Cappuccino,32.00,Espresso Bar,${MILK_CELL}`,
  `Mocha,37.00,Espresso Bar,${MILK_CELL}`,
  `Caramel Latte,38.00,Espresso Bar,${MILK_CELL}`,
  "Batch Brew,20.00,Brewed & Filter,",
  `Pour Over,39.00,Brewed & Filter,${TEMP_CELL}`,
  `Cold Brew,31.00,Brewed & Filter,${TEMP_CELL}`,
  `Green Tea Latte,34.00,Not Coffee,${TEMP_CELL}`,
  "Hot Chocolate,31.00,Not Coffee,",
  `Spiced Chai,32.00,Not Coffee,${MILK_CELL}`,
  "Fresh Orange Juice,29.00,Not Coffee,",
  "Butter Croissant,22.00,Bakery,",
  "Almond Croissant,27.00,Bakery,",
  "Banana Bread Slice,21.00,Bakery,",
  "Sourdough Toast & Jam,19.00,Bakery,",
  "Cinnamon Roll,25.00,Bakery,",
  "House Blend 250g,180.00,Retail Beans,",
  "Single Origin 250g,225.00,Retail Beans,",
  "Cold Brew Bottle 1L,95.00,Retail Beans,",
].join("\n");

// ---- deterministic RNG (mulberry32) ------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Weighted<T> = [T, number];

function pick<T>(rand: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

function wpick<T>(rand: () => number, pairs: readonly Weighted<T>[]): T {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

interface DemoProduct {
  name: string;
  price: number;
  options: readonly { name: string; add: number }[] | null;
  weight: number;
}

const CASHIERS = ["Ava", "Marco", "Priya", "Sam"] as const;
// Shop hours 07:00-18:00 with morning peak, lunch bump, afternoon tail.
const HOUR_WEIGHTS: readonly Weighted<number>[] = [
  [7, 3], [8, 7], [9, 8], [10, 6], [11, 5], [12, 7], [13, 6],
  [14, 4], [15, 5], [16, 5], [17, 3], [18, 2],
];

function csvEscape(s: string): string {
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Build the demo sales CSV. 56 days ending today, ~727 orders, one order per
 * row: order #,date,time,cashier,items,item count,total. Item summaries match
 * the demo menu names and option descriptions exactly so parseSalesCsv links
 * them back to the catalog (including option colors).
 */
export function buildDemoSalesCsv(): string {
  const rand = mulberry32(20261228);
  const products: readonly DemoProduct[] = [
    { name: "Espresso", price: 24, options: null, weight: 10 },
    { name: "Cortado", price: 27, options: null, weight: 10 },
    { name: "Flat White", price: 31, options: MILK, weight: 10 },
    { name: "Latte", price: 32, options: MILK, weight: 10 },
    { name: "Cappuccino", price: 32, options: MILK, weight: 10 },
    { name: "Mocha", price: 37, options: MILK, weight: 10 },
    { name: "Caramel Latte", price: 38, options: MILK, weight: 10 },
    { name: "Batch Brew", price: 20, options: null, weight: 5 },
    { name: "Pour Over", price: 39, options: TEMP, weight: 5 },
    { name: "Cold Brew", price: 31, options: TEMP, weight: 5 },
    { name: "Green Tea Latte", price: 34, options: TEMP, weight: 4 },
    { name: "Hot Chocolate", price: 31, options: null, weight: 4 },
    { name: "Spiced Chai", price: 32, options: MILK, weight: 4 },
    { name: "Fresh Orange Juice", price: 29, options: null, weight: 4 },
    { name: "Butter Croissant", price: 22, options: null, weight: 5 },
    { name: "Almond Croissant", price: 27, options: null, weight: 5 },
    { name: "Banana Bread Slice", price: 21, options: null, weight: 5 },
    { name: "Sourdough Toast & Jam", price: 19, options: null, weight: 5 },
    { name: "Cinnamon Roll", price: 25, options: null, weight: 5 },
    { name: "House Blend 250g", price: 180, options: null, weight: 0.8 },
    { name: "Single Origin 250g", price: 225, options: null, weight: 0.8 },
    { name: "Cold Brew Bottle 1L", price: 95, options: null, weight: 0.8 },
  ];

  const unitPrice = (p: DemoProduct, opt: { add: number } | null): number =>
    p.price + (opt ? opt.add : 0);

  const rows: string[] = [
    "order #,date,time,cashier,items,item count,total",
  ];
  let orderCounter = 0;

  const today = new Date();
  const DAYS = 56;
  for (let d = DAYS - 1; d >= 0; d -= 1) {
    const day = new Date(today);
    day.setDate(today.getDate() - d);
    const dow = day.getDay();
    // Quieter Mondays, busier Fri-Sun.
    const dayFactor = dow === 1 ? 0.65 : dow === 0 || dow === 6 ? 1.3 : dow === 5 ? 1.15 : 1;
    const dateStr = `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`;
    const nOrders = Math.max(3, Math.round((9 + rand() * 7) * dayFactor));
    for (let o = 0; o < nOrders; o += 1) {
      orderCounter += 1;
      const nLines = wpick(rand, [
        [1, 3], [2, 6], [3, 4], [4, 1.5],
      ] as Weighted<number>[]);
      const lines: { product: DemoProduct; opt: { name: string; add: number } | null; qty: number }[] = [];
      const used = new Set<string>();
      for (let i = 0; i < nLines; i += 1) {
        const p = wpick(rand, products.map((p) => [p, p.weight] as Weighted<DemoProduct>));
        if (used.has(p.name) && rand() < 0.7) continue;
        used.add(p.name);
        const opt = p.options && rand() < 0.55
          ? pick(rand, p.options as readonly { name: string; add: number }[])
          : null;
        const qty = opt ? 1 : wpick(rand, [[1, 6], [2, 2.5], [3, 0.7]] as Weighted<number>[]);
        lines.push({ product: p, opt, qty });
      }
      if (lines.length === 0) {
        lines.push({ product: products[3], opt: null, qty: 1 });
      }

      const hour = wpick(rand, HOUR_WEIGHTS);
      const time = `${pad2(hour)}:${pad2(Math.floor(rand() * 60))}:${pad2(Math.floor(rand() * 60))}`;
      const summary = lines
        .map((l) => `${String(l.qty)} x ${l.product.name}` + (l.opt ? ` (${l.opt.name})` : ""))
        .join(", ");
      const count = lines.reduce((t, l) => t + l.qty, 0);
      const total = round2(lines.reduce((t, l) => t + unitPrice(l.product, l.opt) * l.qty, 0));

      rows.push(
        [
          String(orderCounter),
          dateStr,
          time,
          pick(rand, CASHIERS),
          csvEscape(summary),
          String(count),
          total.toFixed(2),
        ].join(",")
      );
    }
  }

  return rows.join("\n");
}
