/** Total sales of several orders, for the accounting export: `id,total` per line, then the sum. */
export function salesCsv(orders) {
  const sum = orders.reduce((acc, o) => acc + o.total, 0);
  return ['id,total', ...orders.map((o) => `${o.id},${o.total.toFixed(2)}`), `sum,${sum.toFixed(2)}`].join('\n');
}
