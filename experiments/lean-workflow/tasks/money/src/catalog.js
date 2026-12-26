/** Prices are in dollars. */
export const catalog = {
  mug: { name: 'Mug', price: 12.5 },
  pen: { name: 'Pen', price: 0.1 },
  bag: { name: 'Bag', price: 39.95 },
};

export function priceOf(sku) {
  const product = catalog[sku];
  if (!product) throw new Error(`Unknown product: ${sku}`);
  return product.price;
}
