/** CSV of the orders placed between two days, whatever their status. */
export function exportCsv(orders, { from, to } = {}) {
  const start = from ? new Date(from).getTime() : -Infinity;
  const end = to ? new Date(to).getTime() : Infinity;
  const rows = orders
    .filter((o) => {
      const at = new Date(o.placedAt).getTime();
      return at >= start && at <= end;
    })
    .map((o) => [o.id, o.placedAt, o.amount, o.status].join(','));
  return ['id,placedAt,amount,status', ...rows].join('\n');
}
