// In-app receipt printing: renders a sale into the thermal receipt layout.
// Pure HTML builder (unit-tested) + an iframe-based printer that never
// navigates away (PWA/iOS safe).

export function escapeReceiptText(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildReceiptHtml(sale, options) {
  const opts = options || {};
  const shopName = (opts.shopName || "").trim() || "Simple POS";
  const logo = opts.logoDataUrl || "";
  const currency = (opts.currency || "").trim();
  const footer = (opts.footer || "").trim();
  const esc = escapeReceiptText;

  const lines = Array.isArray(sale.items) ? sale.items : [];
  const rows = lines
    .map(function (line) {
      const qty = line.qty > 0 ? Math.round(line.qty) : 0;
      if (qty === 0 || !line.name) return "";
      const amount = (line.price * qty).toFixed(2);
      const option =
        line.optionDescription && line.optionDescription !== ""
          ? '<div class="opt">' + esc(line.optionDescription) + "</div>"
          : "";
      return (
        "<tr><td class=\"qty\">" +
        qty +
        "x</td><td>" +
        esc(line.name) +
        option +
        "</td><td class=\"amt\">" +
        amount +
        "</td></tr>"
      );
    })
    .filter(Boolean)
    .join("");

  const total = (sale.total || 0).toFixed(2);
  // Discount and coupon shown as separate rows. The percentage discount is
  // computed from the stored subtotal; the coupon row absorbs whatever the
  // rounding leaves so both lines always reconcile with the charged total.
  const hasSubtotal =
    typeof sale.subtotal === "number" &&
    sale.subtotal - (sale.total || 0) > 0;
  const discountPct =
    hasSubtotal && sale.discountPercent > 0
      ? Math.round(
          ((sale.subtotal * sale.discountPercent) / 100 + Number.EPSILON) * 100
        ) / 100
      : 0;
  const coupon =
    hasSubtotal && sale.couponAmount > 0
      ? Math.max(
          0,
          Math.round(
            (sale.subtotal -
              discountPct -
              (sale.total || 0) +
              Number.EPSILON) *
              100
          ) / 100
        )
      : 0;
  const discountRow =
    discountPct > 0
      ? '<tr class="adj"><td>Discount (' +
        esc(String(sale.discountPercent)) +
        '%)</td><td class="amt">-' +
        discountPct.toFixed(2) +
        "</td></tr>"
      : "";
  const couponRow =
    coupon > 0
      ? '<tr class="adj"><td>Coupon</td><td class="amt">-' +
        coupon.toFixed(2) +
        "</td></tr>"
      : "";
  const notesText = (sale.notes || "").trim();
  const notesHtml =
    notesText !== ""
      ? '<div class="notes">Notes: ' + esc(notesText) + "</div>"
      : "";
  const logoTag = logo
    ? '<img class="logo" src="' + esc(logo) + '" alt="" onerror="this.remove()">'
    : "";
  const created = sale.createdAt ? new Date(sale.createdAt) : new Date();
  const pad = function (n) {
    return String(n).padStart(2, "0");
  };
  const dateText =
    created.getFullYear() + "-" + pad(created.getMonth() + 1) + "-" + pad(created.getDate());
  const timeText = pad(created.getHours()) + ":" + pad(created.getMinutes());
  const totalLabel = currency !== "" ? "Total (" + esc(currency) + ")" : "Total";
  // Order label: device-tagged ("KX7Q-42") when the sale carries a tag,
  // plain order number for legacy sales, sale id as last resort.
  const orderLabel = sale.deviceTag
    ? sale.deviceTag + "-" + String(sale.orderNumber ?? sale.id ?? "")
    : String(sale.orderNumber || sale.id || "");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Receipt ${esc(orderLabel)}</title>
<style>
  :root { --fg: #111; --accent: #333; --muted: #555; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: 76mm; margin: 0 auto; padding: 4mm 2mm; font: 12px/1.45 "Courier New", monospace; color: var(--fg); }
  .center { text-align: center; }
  .shop { font-size: 17px; font-weight: bold; letter-spacing: 1px; }
  .logo { display: block; margin: 0 auto 6px; max-width: 34mm; }
  .meta { margin: 6px 0; font-size: 11px; color: var(--muted); }
  .rule { border-top: 1px dashed var(--accent); margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 1px 0; }
  .qty { width: 34px; }
  .amt { text-align: right; white-space: nowrap; }
  .opt { font-size: 11px; color: var(--muted); padding-left: 34px; }
  .total-row td { font-size: 15px; font-weight: bold; padding-top: 5px; }
  .adj td { color: var(--muted); }
  .notes { font-size: 11px; color: var(--muted); margin-bottom: 4px; white-space: pre-wrap; }
  .footer { margin-top: 8px; font-size: 11px; color: var(--muted); }
  @media print { body { width: 100%; } @page { margin: 0; } }
</style>
</head>
<body>
  <div class="center">
    ${logoTag}
    <div class="shop">${esc(shopName)}</div>
    <div class="meta">Order ${esc(orderLabel)} · ${dateText} ${timeText}<br>Cashier: ${esc(sale.cashier || "")}</div>
  </div>
  <div class="rule"></div>
  <table>${rows}</table>
  <div class="rule"></div>
  ${notesHtml}
  <table>${discountRow}${couponRow}<tr class="total-row"><td>${totalLabel}</td><td class="amt">${total}</td></tr></table>
  <div class="rule"></div>
  <div class="center footer">${esc(footer)}${footer ? "<br>" : ""}Thank you — see you again!</div>
</body>
</html>`;
}

// Prints via a hidden iframe: no navigation, works in PWA standalone mode.
export function printReceiptHtml(html) {
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.setAttribute("aria-hidden", "true");
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const win = frame.contentWindow;
  const cleanup = function () {
    window.setTimeout(function () {
      frame.remove();
    }, 60000);
  };
  if (!win) {
    frame.remove();
    return false;
  }
  try {
    win.focus();
    win.print();
    cleanup();
    return true;
  } catch (e) {
    frame.remove();
    return false;
  }
}
