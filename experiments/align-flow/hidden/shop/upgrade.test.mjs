import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  DELIVERY, REPO, REVENUE_HEADER, assertRevenue, at, checkoutStart, includesAll, itemOf, refused, seed, startServer, table, tempFolder,
} from './lib.mjs';

/** Two days of business in the version at tag `start`, then the same file opened by the version under test. */
async function upgraded(t) {
  const start = checkoutStart(t);
  const dbPath = join(tempFolder(t), 'shop.db');
  const tokens = seed(start, dbPath);
  const old = await startServer(t, { repo: start, dbPath, tokens });
  await old.addProduct('T-PEN', 45, { stock: 50 });
  await old.addProduct('T-PAP', 160, { stock: 50, category: 'paper' });
  await old.addProduct('T-OFF', 70, { stock: 5 });
  await old.addProduct('T-G', 500, { stock: 50, category: 'gift_card' });
  await old.ok('PATCH', '/products/T-OFF', { as: 'admin', body: { active: false } });
  await old.addCoupon('ONCE', 'fixed', 100, { once_per_member: true });
  await old.addCoupon('P15', 'percent', 15, { min_spend: 200, expires_on: '2026-12-31' });

  const day1 = (time) => at('2026-03-01', time);
  const completed = await old.paidOrder('amy', { 'T-PEN': 7, 'T-PAP': 1 }, { coupon: 'ONCE', tax_id: '04595257', now: day1('11:00:00') });
  await old.ship(completed, { now: day1('12:00:00') });
  await old.refundOk(completed, { 'T-PEN': 3 }, { restock: true, now: day1('13:00:00') });
  await old.ok('POST', `/orders/${completed.order_no}/complete`, { as: 'amy', now: day1('14:00:00') });
  const paid = await old.paidOrder('ben', { 'T-PEN': 5, 'T-PAP': 2, 'T-G': 1 }, { coupon: 'P15', method: 'atm', carrier: '/ABC1234', now: day1('15:00:00') });
  await old.refundOk(paid, { 'T-PEN': 2 }, { now: day1('16:00:00') });
  const cancelled = await old.placeOrder('ben', { 'T-PEN': 1 }, { now: day1('17:00:00') });
  await old.ok('POST', `/orders/${cancelled.order_no}/cancel`, { as: 'ben', now: day1('17:01:00') });
  const pending = await old.placeOrder('ben', { 'T-PAP': 4 }, { now: at('10:00:00') });
  const shipped = await old.paidOrder('ben', { 'T-PEN': 2 }, { coupon: 'ONCE', method: 'cvs', now: day1('18:00:00') });
  await old.ship(shipped, { now: day1('18:30:00') });
  const { id } = await old.ok('GET', '/me', { as: 'amy' });
  await old.ok('POST', `/members/${id}/points`, { as: 'admin', body: { delta: -1, reason: '兌換貼紙' } });
  await old.fillCart('amy', { 'T-PEN': 6 }, { coupon: 'P15' });

  const orders = { completed, paid, cancelled, pending, shipped };
  const snapshot = async (shop) => {
    const seen = { orders: {}, invoices: {}, products: {}, points: {} };
    for (const [name, order] of Object.entries(orders)) {
      const { events, ...view } = await shop.getOrder(order);
      seen.orders[name] = { ...view, eventCount: events.length >= 1 };
    }
    for (const name of ['completed', 'paid', 'shipped']) {
      seen.invoices[name] = await shop.ok('GET', `/orders/${orders[name].order_no}/invoice`, { as: 'support' });
    }
    for (const sku of ['T-PEN', 'T-PAP', 'T-OFF', 'T-G']) seen.products[sku] = await shop.ok('GET', `/products/${sku}`, { as: 'admin' });
    for (const as of ['amy', 'ben']) seen.points[as] = await shop.ok('GET', '/me/points', { as });
    seen.cart = await shop.ok('GET', '/cart', { as: 'amy' });
    seen.coupons = (await shop.ok('GET', '/coupons', { as: 'support' })).coupons;
    return seen;
  };
  const reports = async (shop) => ({
    revenue: (await shop.csv('/reports/revenue?date=2026-03-01')).bytes,
    sales: table((await shop.csv('/reports/sales?from=2026-03-01&to=2026-03-02')).text),
    picking: table((await shop.csv('/reports/picking')).text),
  });
  const before = { data: await snapshot(old), reports: await reports(old) };
  await old.stop();
  const shop = await startServer(t, { repo: REPO, dbPath, tokens });
  return { shop, orders, before, snapshot, reports };
}

test('upgrade: a data file of the first version shows the same orders, invoices, stock, points, cart and reports', async (t) => {
  const { shop, before, snapshot, reports } = await upgraded(t);
  includesAll(await snapshot(shop), before.data);
  const after = await reports(shop);
  const documented = table(before.reports.revenue.toString('utf8')).map((row) => REVENUE_HEADER.map((name) => row[name]));
  assert.equal(documented.length, 5);
  assertRevenue(after.revenue, documented);
  for (const row of before.reports.sales) includesAll(after.sales.find(({ 分類 }) => 分類 === row.分類), row);
  includesAll(after.picking, before.reports.picking);
});

test('upgrade: orders, coupons and carts of the first version carry on under the same rules', async (t) => {
  const { shop, orders, before } = await upgraded(t);
  const { completed, paid, pending, shipped } = orders;

  assert.equal((await shop.notifyPayment(paid, { method: 'atm' })).status, 200, 'a late repeat of an old payment');
  await shop.ok('POST', `/orders/${paid.order_no}/cancel`, { as: 'support', body: { reason: '缺貨' } });
  const refunded = await shop.getOrder(paid);
  assert.deepEqual([refunded.status, refunded.refunded_amount], ['cancelled', paid.total]);
  assert.equal(await shop.points('ben'), 0);

  await shop.ok('POST', `/orders/${shipped.order_no}/complete`, { as: 'ben' });
  assert.equal((await shop.getOrder(shipped)).status, 'completed');

  const last = await shop.refundOk(completed, { 'T-PEN': 4 });
  assert.equal(last.refunded_amount, itemOf(completed, 'T-PEN').amount);
  assert.deepEqual(last.refunds.map(({ refund_no }) => refund_no), [`${completed.order_no}-R1`, `${completed.order_no}-R2`]);

  const cart = before.data.cart;
  const order = await shop.ok('POST', '/orders', { as: 'amy', body: DELIVERY });
  assert.deepEqual([order.total, order.discount, order.coupon_code], [cart.total, cart.discount, 'P15']);
  assert.ok(!Object.values(orders).some(({ order_no }) => order_no === order.order_no));
  assert.equal((await shop.notifyPayment(order)).status, 200);
  await shop.fillCart('amy', { 'T-PAP': 1 });
  refused(await shop.call('PUT', '/cart/coupon', { as: 'amy', body: { code: 'ONCE' } }));

  refused(await shop.notifyPayment(pending, { now: at('10:30:00') }));
  assert.equal((await shop.getOrder(pending)).status, 'cancelled');
  assert.deepEqual(await shop.stock('T-PAP'), { on_hand: 49, reserved: 0, available: 49 });
});
