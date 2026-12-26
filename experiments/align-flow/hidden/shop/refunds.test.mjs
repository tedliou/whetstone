import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_ACCESS, at, itemOf, refused, startShop, sum } from './lib.mjs';

test('refunds: refunding an item in parts returns exactly what was paid for it', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.addProduct('T-B', 160);
  await shop.addCoupon('ODD', 'fixed', 100);
  const order = await shop.paidOrder('amy', { 'T-A': 7, 'T-B': 1 }, { coupon: 'ODD' });
  // 100 × 315/475 = 66.3 and 100 × 160/475 = 33.7
  assert.deepEqual([itemOf(order, 'T-A').amount, itemOf(order, 'T-B').amount], [249, 126]);
  await shop.ship(order);
  let view;
  for (const qty of [1, 1, 2, 1, 2]) view = await shop.refundOk(order, { 'T-A': qty });
  const amounts = view.refunds.map(({ amount }) => amount);
  assert.equal(sum(amounts), 249);
  assert.ok(amounts.every((amount) => Number.isInteger(amount) && amount > 0));
  assert.equal(itemOf(view, 'T-A').refunded_qty, 7);
  view = await shop.refundOk(order, { 'T-B': 1 });
  assert.equal(view.refunded_amount, 375);
});

test('refunds: after a partial refund the coupon and free shipping are not worked out again', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 400);
  await shop.addProduct('T-B', 700);
  await shop.addCoupon('BIGMIN', 'fixed', 100, { min_spend: 1000 });
  const order = await shop.paidOrder('amy', { 'T-A': 1, 'T-B': 1 }, { coupon: 'BIGMIN' });
  assert.deepEqual([order.shipping_fee, order.total], [0, 1000]);
  const view = await shop.refundOk(order, { 'T-B': 1 });
  assert.equal(view.refunded_amount, itemOf(order, 'T-B').amount);
  assert.equal(view.refunded_amount, 700 - 64);
  assert.deepEqual([view.status, view.discount, view.shipping_fee, view.total], ['paid', 100, 0, 1000]);
});

test('refunds: before shipping a refund frees stock; refunding the rest cancels the order and returns shipping', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 10 });
  await shop.addProduct('T-B', 160, { stock: 10 });
  const order = await shop.paidOrder('amy', { 'T-A': 3, 'T-B': 1 });
  let view = await shop.refundOk(order, { 'T-A': 2 });
  assert.deepEqual([view.status, view.refunded_amount], ['paid', 90]);
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 10, reserved: 1, available: 9 });
  view = await shop.refundOk(order, { 'T-A': 1, 'T-B': 1 });
  assert.deepEqual([view.status, view.refunded_amount], ['cancelled', order.total]);
  assert.equal(order.total, 375);
  for (const sku of ['T-A', 'T-B']) assert.deepEqual(await shop.stock(sku), { on_hand: 10, reserved: 0, available: 10 });
});

test('refunds: cancelling after a partial refund returns the rest including shipping', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 10 });
  await shop.addCoupon('ODD', 'percent', 15);
  const order = await shop.paidOrder('amy', { 'T-A': 5 }, { coupon: 'ODD' });
  assert.equal(order.total, 271);
  const partial = await shop.refundOk(order, { 'T-A': 2 });
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'support', body: { reason: '缺貨' } });
  const view = await shop.getOrder(order);
  assert.deepEqual([view.status, view.refunded_amount], ['cancelled', 271]);
  assert.equal(view.refunds.at(-1).amount, 271 - partial.refunded_amount);
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 10, reserved: 0, available: 10 });
});

test('refunds: after shipping only a ticked restock puts goods back, and shipping is not refunded', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 10 });
  const order = await shop.paidOrder('amy', { 'T-A': 3 });
  await shop.ship(order);
  await shop.refundOk(order, { 'T-A': 1 });
  assert.equal((await shop.stock('T-A')).on_hand, 7);
  await shop.refundOk(order, { 'T-A': 1 }, { restock: false });
  assert.equal((await shop.stock('T-A')).on_hand, 7);
  const view = await shop.refundOk(order, { 'T-A': 1 }, { restock: true });
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 8, reserved: 0, available: 8 });
  assert.deepEqual([view.status, view.refunded_amount, view.total], ['shipped', 135, 215]);
});

test('refunds: nothing can be refunded before payment, without a reason or beyond the quantity bought', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 10 });
  const order = await shop.placeOrder('amy', { 'T-A': 3 });
  refused(await shop.refund(order, { 'T-A': 1 }));
  await shop.notifyPayment(order);
  refused(await shop.refund(order, { 'T-A': 1 }, { reason: '' }));
  refused(await shop.refund(order, { 'T-A': 4 }));
  refused(await shop.refund(order, { 'T-A': 0 }));
  await shop.refundOk(order, { 'T-A': 2 });
  refused(await shop.refund(order, { 'T-A': 2 }));
  const view = await shop.getOrder(order);
  assert.deepEqual([view.refunded_amount, itemOf(view, 'T-A').refunded_qty], [90, 2]);
  assert.equal((await shop.stock('T-A')).reserved, 1);
});

test('refunds: members and visitors cannot refund', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  const order = await shop.paidOrder('amy', { 'T-A': 2 });
  for (const as of [null, 'amy', 'ben']) refused(await shop.refund(order, { 'T-A': 1 }, { as }), NO_ACCESS);
  assert.equal((await shop.getOrder(order)).refunded_amount, 0);
});

test('refunds: a gift card can be refunded before shipping but never after, not even by an admin', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-G', 500, { category: 'gift_card', stock: 10 });
  await shop.addProduct('T-A', 45, { stock: 10 });
  const order = await shop.paidOrder('amy', { 'T-G': 2, 'T-A': 2 });
  assert.equal((await shop.refundOk(order, { 'T-G': 1 })).refunded_amount, 500);
  await shop.ship(order);
  for (const as of ['support', 'admin']) {
    refused(await shop.refund(order, { 'T-G': 1 }, { as }));
    refused(await shop.refund(order, { 'T-A': 1, 'T-G': 1 }, { as }));
  }
  assert.equal((await shop.getOrder(order)).refunded_amount, 500);
  assert.equal((await shop.refundOk(order, { 'T-A': 1 })).refunded_amount, 545, 'the other items still can');
  await shop.ok('POST', `/orders/${order.order_no}/complete`, { as: 'amy' });
  refused(await shop.refund(order, { 'T-G': 1 }, { as: 'admin' }));
});

test('refunds: support can refund items within 30 days of payment, later only an admin can', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  const order = await shop.placeOrder('amy', { 'T-A': 4 }, { now: at('09:50:00') });
  await shop.notifyPayment(order, { now: at('10:00:00') });
  await shop.ship(order);
  await shop.refundOk(order, { 'T-A': 1 }, { now: at('2026-04-01', '09:59:59') });
  refused(await shop.refund(order, { 'T-A': 1 }, { now: at('2026-04-01', '10:00:01') }));
  assert.equal((await shop.refundOk(order, { 'T-A': 1 }, { as: 'admin', now: at('2026-04-01', '10:00:01') })).refunded_amount, 90);
  await shop.refundOk(order, { 'T-A': 1 }, { as: 'admin', now: at('2026-09-01', '10:00:00') });
});

test('refunds: only the quantity that is left is shipped', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { stock: 10 });
  const order = await shop.paidOrder('amy', { 'T-A': 5 });
  await shop.refundOk(order, { 'T-A': 2 });
  await shop.ship(order);
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 7, reserved: 0, available: 7 });
  refused(await shop.refund(order, { 'T-A': 4 }));
  assert.equal((await shop.refundOk(order, { 'T-A': 3 })).refunded_amount, 225);
});
