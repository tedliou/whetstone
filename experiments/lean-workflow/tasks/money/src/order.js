import { subtotal, discount } from './cart.js';
import { taxOn } from './tax.js';

export function createOrder(id, lines, { percentOff = 0 } = {}) {
  const sub = subtotal(lines);
  const off = discount(sub, percentOff);
  const tax = taxOn(sub - off);
  return { id, lines, subtotal: sub, discount: off, tax, total: sub - off + tax };
}
