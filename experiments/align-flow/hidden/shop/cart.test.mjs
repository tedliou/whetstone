import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELIVERY, NO_ACCESS, itemOf, refused, startShop } from './lib.mjs';

const quote = ({ subtotal, discount, shipping_fee, total }) => [subtotal, discount, shipping_fee, total];

test('cart: a member sets quantities and removes items, and sees the amounts', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.addProduct('T-B', 160, { category: 'paper' });
  await shop.fillCart('amy', { 'T-A': 2, 'T-B': 1 });
  const cart = await shop.fillCart('amy', { 'T-A': 3 });
  assert.deepEqual(cart.items.map(({ sku, qty }) => [sku, qty]).sort(), [['T-A', 3], ['T-B', 1]]);
  assert.deepEqual(quote(cart), [295, 0, 80, 375]);
  await shop.ok('DELETE', '/cart/items/T-B', { as: 'amy' });
  assert.deepEqual(quote(await shop.ok('GET', '/cart', { as: 'amy' })), [135, 0, 80, 215]);
  assert.deepEqual((await shop.ok('GET', '/cart', { as: 'ben' })).items, [], 'another member has their own cart');
});

test('cart: only members have a cart and can check out', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  for (const as of [undefined, 'support', 'admin']) {
    refused(await shop.call('GET', '/cart', { as }), NO_ACCESS);
    refused(await shop.call('PUT', '/cart/items/T-A', { as, body: { qty: 1 } }), NO_ACCESS);
    refused(await shop.call('POST', '/orders', { as, body: DELIVERY }), NO_ACCESS);
  }
});

test('cart: a cart does not reserve stock, only checkout does', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 3 });
  await shop.fillCart('amy', { 'T-A': 3 });
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 3, reserved: 0, available: 3 });
  await shop.placeOrder('ben', { 'T-A': 2 });
  refused(await shop.call('POST', '/orders', { as: 'amy', body: DELIVERY }));
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 3, reserved: 2, available: 1 });
  await shop.fillCart('amy', { 'T-A': 1 });
  await shop.ok('POST', '/orders', { as: 'amy', body: DELIVERY });
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 3, reserved: 3, available: 0 });
});

test('cart: the amounts shown are the amounts of the order, and checkout empties the cart', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.addCoupon('CARTPCT', 'percent', 15);
  const cart = await shop.fillCart('amy', { 'T-A': 7, 'T-G': 1 }, { coupon: 'CARTPCT' });
  assert.deepEqual(quote(cart), [815, 47, 80, 848]);
  const order = await shop.ok('POST', '/orders', { as: 'amy', body: DELIVERY });
  assert.deepEqual(quote(order), quote(cart));
  const after = await shop.ok('GET', '/cart', { as: 'amy' });
  assert.deepEqual(after.items, []);
  assert.equal(after.coupon_code ?? null, null);
});

test('cart: a price change shows in an open cart but not in an order already placed', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { name: '舊名' });
  await shop.fillCart('ben', { 'T-A': 2 });
  const order = await shop.placeOrder('amy', { 'T-A': 2 });
  await shop.ok('PATCH', '/products/T-A', { as: 'admin', body: { price: 60, name: '新名' } });
  assert.deepEqual(quote(await shop.ok('GET', '/cart', { as: 'ben' })), [120, 0, 80, 200]);
  assert.equal((await shop.notifyPayment(order, { amount: 170 })).status, 200);
  const later = await shop.getOrder(order);
  assert.deepEqual(quote(later), [90, 0, 80, 170]);
  assert.deepEqual([itemOf(later, 'T-A').name, itemOf(later, 'T-A').unit_price], ['舊名', 45]);
});

test('shipping: NT$80 below NT$999 of goods, free from NT$999', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-998', 998);
  await shop.addProduct('T-999', 999);
  assert.deepEqual(quote(await shop.fillCart('amy', { 'T-998': 1 })), [998, 0, 80, 1078]);
  assert.deepEqual(quote(await shop.fillCart('ben', { 'T-999': 1 })), [999, 0, 0, 999]);
});

test('shipping: the free shipping threshold looks at the goods amount after the discount', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 1100);
  await shop.addCoupon('MINUS101', 'fixed', 101);
  await shop.addCoupon('MINUS102', 'fixed', 102);
  assert.deepEqual(quote(await shop.fillCart('amy', { 'T-A': 1 }, { coupon: 'MINUS101' })), [1100, 101, 0, 999]);
  assert.deepEqual(quote(await shop.fillCart('ben', { 'T-A': 1 }, { coupon: 'MINUS102' })), [1100, 102, 80, 1078]);
});

test('shipping: gift cards count towards free shipping, and gift cards alone never pay shipping', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  assert.deepEqual(quote(await shop.fillCart('amy', { 'T-G': 1 })), [500, 0, 0, 500]);
  assert.deepEqual(quote(await shop.fillCart('amy', { 'T-A': 1 })), [545, 0, 80, 625]);
  assert.deepEqual(quote(await shop.fillCart('amy', { 'T-G': 2 })), [1045, 0, 0, 1045]);
});
