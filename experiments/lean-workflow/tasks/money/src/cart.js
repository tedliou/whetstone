import { priceOf } from './catalog.js';

/** Lines are { sku, quantity }. */
export function subtotal(lines) {
  return lines.reduce((sum, line) => sum + priceOf(line.sku) * line.quantity, 0);
}

export function discount(amount, percent) {
  return amount * (percent / 100);
}
