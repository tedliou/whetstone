/** Orders are { id, placedAt, amount, status }; `placedAt` is an ISO string in UTC. */
export function paid(orders) {
  return orders.filter((o) => o.status === 'paid');
}
