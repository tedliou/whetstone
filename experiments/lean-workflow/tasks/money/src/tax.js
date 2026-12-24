export const TAX_RATE = 0.05;

export function taxOn(amount) {
  return amount * TAX_RATE;
}
