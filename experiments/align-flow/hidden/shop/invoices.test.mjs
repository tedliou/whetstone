import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELIVERY, NO_ACCESS, TAX_ID, at, includesAll, refused, startShop, sum } from './lib.mjs';

const invoiceOf = (shop, order) => shop.ok('GET', `/orders/${order.order_no}/invoice`, { as: 'support' });

async function setUp(t) {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { name: '測試筆' });
  await shop.addProduct('T-DESK', 480, { category: 'desk', name: '測試筆筒' });
  await shop.addCoupon('MINUS100', 'fixed', 100);
  return shop;
}

function assertAddsUp(part) {
  for (const line of part.lines) {
    if (line.unit_price !== undefined) assert.equal(line.qty * line.unit_price, line.amount);
  }
  assert.equal(sum(part.lines.map(({ amount }) => amount)), part.total_amount);
  assert.equal(part.sales_amount + part.tax_amount, part.total_amount);
}

test('invoice: lines are the goods, one negative discount line and shipping, and add up to the amount paid', async (t) => {
  const shop = await setUp(t);
  const order = await shop.placeOrder('amy', { 'T-PEN': 2, 'T-DESK': 1 }, { coupon: 'MINUS100', now: at('23:50:00') });
  await shop.notifyPayment(order, { now: at('2026-03-03', '00:10:00') });
  const invoice = await invoiceOf(shop, order);
  includesAll(invoice, {
    order_no: order.order_no,
    issued_on: '2026-03-03',
    buyer: { tax_id: null, name: DELIVERY.recipient },
    carrier: null,
    sales_amount: 550,
    tax_amount: 0,
    total_amount: 550,
    allowances: [],
  });
  includesAll(invoice.lines, [
    { seq: 1, description: '測試筆', qty: 2, unit_price: 45, amount: 90 },
    { seq: 2, description: '測試筆筒', qty: 1, unit_price: 480, amount: 480 },
    { seq: 3, qty: 1, unit_price: -100, amount: -100 },
    { seq: 4, qty: 1, unit_price: 80, amount: 80 },
  ]);
  assertAddsUp(invoice);
});

test('invoice: discount and shipping lines are left out when there are none', async (t) => {
  const shop = await setUp(t);
  const order = await shop.paidOrder('amy', { 'T-DESK': 3 }, { carrier: '/ABC1234' });
  const invoice = await invoiceOf(shop, order);
  includesAll(invoice.lines, [{ seq: 1, description: '測試筆筒', qty: 3, unit_price: 480, amount: 1440 }]);
  assert.equal(invoice.carrier, '/ABC1234');
  assertAddsUp(invoice);
});

test('invoice: with a company tax number the 5% tax is split off', async (t) => {
  const shop = await setUp(t);
  const order = await shop.paidOrder('amy', { 'T-PEN': 1, 'T-DESK': 1 }, { coupon: 'MINUS100', tax_id: TAX_ID });
  const invoice = await invoiceOf(shop, order);
  assert.equal(invoice.buyer.tax_id, TAX_ID);
  assert.deepEqual([invoice.sales_amount, invoice.tax_amount, invoice.total_amount], [481, 24, 505]);
  assertAddsUp(invoice);
});

test('invoice: every refund adds one allowance and leaves the original invoice as it was', async (t) => {
  const shop = await setUp(t);
  const order = await shop.paidOrder('amy', { 'T-PEN': 3, 'T-DESK': 1 }, { coupon: 'MINUS100', tax_id: TAX_ID });
  const { allowances: none, ...original } = await invoiceOf(shop, order);
  assert.deepEqual(none, []);
  await shop.refundOk(order, { 'T-PEN': 1 }, { now: at('2026-03-05', '00:00:00') });
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'support', now: at('2026-03-06', '09:00:00'), body: { reason: '缺貨' } });
  const { refunds } = await shop.getOrder(order);
  const { allowances, ...later } = await invoiceOf(shop, order);
  assert.deepEqual(later, original);
  assert.equal(refunds.length, 2);
  assert.deepEqual(allowances.map(({ refund_no, total_amount }) => [refund_no, total_amount]), refunds.map(({ refund_no, amount }) => [refund_no, amount]));
  assert.deepEqual(allowances.map(({ refund_no, issued_on }) => [refund_no, issued_on]), [
    [`${order.order_no}-R1`, '2026-03-05'], [`${order.order_no}-R2`, '2026-03-06'],
  ]);
  allowances.forEach(assertAddsUp);
  assert.ok(allowances.every(({ tax_amount }) => tax_amount > 0));
  assert.equal(sum(allowances.map(({ total_amount }) => total_amount)), original.total_amount);
});

test('invoice: there is none before payment (409), and only staff can read it', async (t) => {
  const shop = await setUp(t);
  const order = await shop.placeOrder('amy', { 'T-PEN': 1 });
  const read = (as) => shop.call('GET', `/orders/${order.order_no}/invoice`, { as });
  refused(await read('support'), 409);
  await shop.notifyPayment(order);
  assert.equal((await read('support')).status, 200);
  assert.equal((await read('admin')).status, 200);
  for (const as of [undefined, 'amy']) refused(await read(as), NO_ACCESS);
});
