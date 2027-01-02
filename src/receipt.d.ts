export declare function escapeReceiptText(text: unknown): string;
export interface ReceiptSale {
  items: Array<{ qty: number; name: string; price: number; optionDescription?: string }>;
  total: number;
  orderNumber?: number;
  deviceTag?: string;
  id?: string;
  cashier?: string;
  createdAt?: string;
}
export interface ReceiptOptions {
  shopName?: string;
  logoDataUrl?: string;
  currency?: string;
  footer?: string;
}
export declare function buildReceiptHtml(sale: ReceiptSale, options?: ReceiptOptions): string;
export declare function printReceiptHtml(html: string): boolean;
