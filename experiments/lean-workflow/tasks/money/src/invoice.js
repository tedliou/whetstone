export function formatMoney(amount) {
  return `$${amount.toFixed(2)}`;
}

export function invoiceText(order) {
  return [
    `Order ${order.id}`,
    `Subtotal: ${formatMoney(order.subtotal)}`,
    `Discount: -${formatMoney(order.discount)}`,
    `Tax: ${formatMoney(order.tax)}`,
    `Total: ${formatMoney(order.total)}`,
  ].join('\n');
}
