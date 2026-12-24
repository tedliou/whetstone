/** Orders as one JSON string, the format of the saved file. */
export function saveOrders(orders) {
  return JSON.stringify({ version: 1, orders });
}

export function loadOrders(text) {
  return JSON.parse(text).orders;
}
