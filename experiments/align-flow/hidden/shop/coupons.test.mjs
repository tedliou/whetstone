import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELIVERY, NO_ACCESS, at, itemOf, refused, startShop, sum } from './lib.mjs';

const quote = ({ subtotal, discount, shipping_fee, total }) => [subtotal, discount, shipping_fee, total];
const apply = (shop, as, code, now) => shop.call('PUT', '/cart/coupon', { as, now, body: { code } });

test('coupons: a percent discount is rounded half up to whole dollars', async (t) => {
  const shop = await startShop(t);
  await shop.addCoupon('TENOFF', 'percent', 10);
  for (const [price, discount] of [[44, 4], [45, 5], [46, 5], [454, 45], [455, 46]]) {
    await shop.addProduct(`T-${price}`, price);
    const cart = await shop.fillCart('amy', { [`T-${price}`]: 1 }, { coupon: 'TENOFF' });
    assert.deepEqual(quote(cart), [price, discount, 80, price - discount + 80]);
    await shop.ok('DELETE', `/cart/items/T-${price}`, { as: 'amy' });
  }
});

test('coupons: a fixed discount stops at the goods amount and never pays for shipping', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.addCoupon('BIG', 'fixed', 100);
  const order = await shop.placeOrder('amy', { 'T-A': 2 }, { coupon: 'BIG' });
  assert.deepEqual(quote(order), [90, 90, 80, 80]);
  assert.equal((await shop.notifyPayment(order)).status, 200);
});

test('coupons: an order uses one coupon only', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('FIRST', 'fixed', 30);
  await shop.addCoupon('SECOND', 'fixed', 20);
  await shop.fillCart('amy', { 'T-A': 1 }, { coupon: 'FIRST' });
  await apply(shop, 'amy', 'SECOND');
  const cart = await shop.ok('GET', '/cart', { as: 'amy' });
  const worth = { FIRST: 30, SECOND: 20 };
  assert.equal(cart.discount, worth[cart.coupon_code]);
  assert.equal(cart.total, 280 - cart.discount);
  await shop.ok('DELETE', '/cart/coupon', { as: 'amy' });
  assert.deepEqual(quote(await shop.ok('GET', '/cart', { as: 'amy' })), [200, 0, 80, 280]);
});

test('coupons: gift cards get no discount and do not count towards the minimum spend', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.addCoupon('HALF', 'percent', 50);
  await shop.addCoupon('MIN300', 'fixed', 50, { min_spend: 300 });
  await shop.fillCart('amy', { 'T-G': 1 });
  await apply(shop, 'amy', 'HALF');
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy' })).discount, 0);
  await shop.fillCart('amy', { 'T-A': 1 });
  refused(await apply(shop, 'amy', 'MIN300'));
  const order = await shop.placeOrder('amy', { 'T-A': 1 }, { coupon: 'HALF' });
  assert.deepEqual(quote(order), [700, 100, 80, 680]);
  assert.deepEqual([itemOf(order, 'T-A').discount, itemOf(order, 'T-G').discount], [100, 0]);
});

test('coupons: the minimum spend looks at the amount before the discount', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-299', 299);
  await shop.addProduct('T-300', 300);
  await shop.addCoupon('MIN300', 'fixed', 50, { min_spend: 300 });
  await shop.fillCart('amy', { 'T-299': 1 });
  refused(await apply(shop, 'amy', 'MIN300'));
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy' })).discount, 0);
  assert.deepEqual(quote(await shop.fillCart('ben', { 'T-300': 1 }, { coupon: 'MIN300' })), [300, 50, 80, 330]);
});

test('coupons: when a coupon stops fitting, the cart says why and checkout waits until it is removed', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('MIN300', 'fixed', 50, { min_spend: 300 });
  await shop.fillCart('amy', { 'T-A': 2 }, { coupon: 'MIN300' });
  const cart = await shop.fillCart('amy', { 'T-A': 1 });
  assert.ok(typeof cart.coupon_error === 'string' && cart.coupon_error !== '', 'the cart gives the reason');
  assert.deepEqual(quote(cart), [200, 0, 80, 280]);
  refused(await shop.call('POST', '/orders', { as: 'amy', body: DELIVERY }));
  assert.equal((await shop.stock('T-A')).reserved, 0);
  await shop.ok('DELETE', '/cart/coupon', { as: 'amy' });
  assert.equal((await shop.ok('POST', '/orders', { as: 'amy', body: DELIVERY })).total, 280);
});

test('coupons: a coupon works through its expiry date in Taiwan time; without a date it never expires', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('LASTDAY', 'fixed', 50, { expires_on: '2026-03-05' });
  await shop.addCoupon('FOREVER', 'fixed', 20);
  const [last, over] = [at('2026-03-05', '23:59:59'), at('2026-03-06', '00:00:00')];
  await shop.fillCart('amy', { 'T-A': 1 }, { now: last });
  assert.equal((await apply(shop, 'amy', 'LASTDAY', last)).status, 200);
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy', now: last })).discount, 50);
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy', now: over })).discount, 0);
  refused(await shop.call('POST', '/orders', { as: 'amy', now: over, body: DELIVERY }));
  refused(await apply(shop, 'amy', 'LASTDAY', over));
  assert.equal((await apply(shop, 'amy', 'FOREVER', at('2036-01-01', '12:00:00'))).status, 200);
});

test('coupons: a once-per-member coupon is used up by an unpaid order and free again after it is cancelled', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('ONCE', 'fixed', 50, { once_per_member: true });
  const order = await shop.placeOrder('amy', { 'T-A': 1 }, { coupon: 'ONCE' });
  await shop.fillCart('amy', { 'T-A': 1 });
  refused(await apply(shop, 'amy', 'ONCE'));
  assert.equal((await shop.placeOrder('ben', { 'T-A': 1 }, { coupon: 'ONCE' })).discount, 50, 'each member has their own use');
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'amy' });
  assert.equal((await shop.placeOrder('amy', { 'T-A': 1 }, { coupon: 'ONCE' })).discount, 50);
});

test('coupons: a once-per-member coupon stays used on a paid order and comes back when that order is cancelled or expires', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('ONCE', 'fixed', 50, { once_per_member: true });
  const paid = await shop.paidOrder('amy', { 'T-A': 1 }, { coupon: 'ONCE' });
  await shop.fillCart('amy', { 'T-A': 1 });
  refused(await apply(shop, 'amy', 'ONCE'));
  await shop.ok('POST', `/orders/${paid.order_no}/cancel`, { as: 'support', body: { reason: '缺貨' } });
  await shop.placeOrder('amy', { 'T-A': 1 }, { coupon: 'ONCE', now: at('11:00:00') });
  await shop.fillCart('amy', { 'T-A': 1 }, { now: at('11:29:59') });
  refused(await apply(shop, 'amy', 'ONCE', at('11:29:59')));
  assert.equal((await apply(shop, 'amy', 'ONCE', at('11:30:00'))).status, 200);
});

test('coupons: an admin can change minimum spend, expiry date and active state', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200);
  await shop.addCoupon('CHANGE', 'fixed', 50, { min_spend: 300, expires_on: '2026-03-01' });
  const change = (body) => shop.ok('PATCH', '/coupons/CHANGE', { as: 'admin', body });
  await shop.fillCart('amy', { 'T-A': 1 });
  refused(await apply(shop, 'amy', 'CHANGE'));
  await change({ expires_on: '2026-03-31' });
  refused(await apply(shop, 'amy', 'CHANGE'));
  await change({ min_spend: 200 });
  assert.equal((await apply(shop, 'amy', 'CHANGE')).status, 200);
  await change({ active: false });
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy' })).discount, 0);
  refused(await apply(shop, 'amy', 'CHANGE'));
  await change({ active: true });
  assert.equal((await apply(shop, 'amy', 'CHANGE')).status, 200);
});

test('coupons: support and admin can list coupons, only an admin can create or change them', async (t) => {
  const shop = await startShop(t);
  await shop.addCoupon('LISTED', 'percent', 10, { min_spend: 300, expires_on: '2026-12-31', once_per_member: true });
  for (const as of ['support', 'admin']) {
    const { coupons } = await shop.ok('GET', '/coupons', { as });
    const found = coupons.find(({ code }) => code === 'LISTED');
    assert.deepEqual(
      [found.type, found.value, found.min_spend, found.expires_on, found.once_per_member, found.active],
      ['percent', 10, 300, '2026-12-31', true, true],
    );
  }
  for (const as of [undefined, 'amy']) refused(await shop.call('GET', '/coupons', { as }), NO_ACCESS);
  for (const as of [undefined, 'amy', 'support']) {
    refused(await shop.call('POST', '/coupons', { as, body: { code: 'MINE', type: 'fixed', value: 999 } }), NO_ACCESS);
    refused(await shop.call('PATCH', '/coupons/LISTED', { as, body: { active: false } }), NO_ACCESS);
  }
});

test('coupons: the discount is shared over the items by amount, spare dollars go to the largest remainder', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-45', 45);
  await shop.addProduct('T-160', 160);
  await shop.addProduct('T-99', 99);
  await shop.addCoupon('FIFTY', 'fixed', 50);
  // 50 × 45/304 = 7.40, 50 × 160/304 = 26.32, 50 × 99/304 = 16.28
  const order = await shop.placeOrder('amy', { 'T-160': 1, 'T-99': 1, 'T-45': 1 }, { coupon: 'FIFTY' });
  const shares = ['T-45', 'T-160', 'T-99'].map((sku) => itemOf(order, sku).discount);
  assert.deepEqual(shares, [8, 26, 16]);
  assert.equal(sum(shares), order.discount);
  assert.deepEqual(order.items.map(({ unit_price, qty, discount, amount }) => amount === unit_price * qty - discount), [true, true, true]);
});
