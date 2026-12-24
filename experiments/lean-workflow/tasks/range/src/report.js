import { inRange, dayOf } from './dates.js';
import { paid } from './orders.js';

/** Paid revenue between two days: { total, count, byDay }. */
export function revenueReport(orders, from, to) {
  const selected = paid(orders).filter((o) => inRange(o.placedAt, from, to));
  const byDay = {};
  for (const o of selected) {
    const day = dayOf(o.placedAt);
    byDay[day] = (byDay[day] ?? 0) + o.amount;
  }
  return {
    total: selected.reduce((sum, o) => sum + o.amount, 0),
    count: selected.length,
    byDay,
  };
}
