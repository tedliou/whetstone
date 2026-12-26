import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { DELIVERY, NO_ACCESS, assertRevenue, at, refused, startShop, sum, table } from './lib.mjs';

const revenue = async (shop, date) => (await shop.csv(`/reports/revenue?date=${date}`)).bytes;

test('revenue: payments and refunds are written in the documented format, in order of time', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-DESK', 480, { category: 'desk' });
  await shop.addProduct('T-PEN', 45);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.addCoupon('MINUS100', 'fixed', 100);
  const first = await shop.placeOrder('amy', { 'T-DESK': 1, 'T-PEN': 1 }, { coupon: 'MINUS100', now: at('14:00:00') });
  const second = await shop.placeOrder('ben', { 'T-G': 2, 'T-PEN': 1 }, { now: at('14:01:00') });
  await shop.notifyPayment(second, { ref: 'ATM-9', method: 'atm', now: at('14:05:33') });
  await shop.notifyPayment(first, { ref: 'CARD-1', now: at('14:06:00') });
  await shop.refundOk(second, { 'T-G': 1 }, { now: at('15:00:00') });
  await shop.refundOk(first, { 'T-PEN': 1 }, { now: at('15:30:01') });
  await shop.ok('POST', `/orders/${first.order_no}/cancel`, { as: 'admin', now: at('16:00:00'), body: { reason: '缺貨' } });
  assert.deepEqual([first.order_no, second.order_no], ['20260302-0001', '20260302-0002']);
  // 100 off is shared 91 to the pen holder and 9 to the pen
  assertRevenue(await revenue(shop, '2026-03-02'), [
    ['2026-03-02', '14:05:33', '付款', '20260302-0002', 'ATM-9', 'ATM 轉帳', 1045, 0, 0, 1045, 1000],
    ['2026-03-02', '14:06:00', '付款', '20260302-0001', 'CARD-1', '信用卡', 525, 100, 80, 505, 0],
    ['2026-03-02', '15:00:00', '退款', '20260302-0002', '20260302-0002-R1', 'ATM 轉帳', -500, 0, 0, -500, -500],
    ['2026-03-02', '15:30:01', '退款', '20260302-0001', '20260302-0001-R1', '信用卡', -45, -9, 0, -36, 0],
    ['2026-03-02', '16:00:00', '退款', '20260302-0001', '20260302-0001-R2', '信用卡', -480, -91, -80, -469, 0],
  ]);
});

test('revenue: a row belongs to the Taiwan day of the payment or refund, not of the order', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 1000);
  const order = await shop.placeOrder('amy', { 'T-A': 2 }, { now: at('2026-03-04', '23:59:00') });
  const other = await shop.placeOrder('ben', { 'T-A': 1 }, { now: at('2026-03-04', '23:59:00') });
  await shop.notifyPayment(other, { ref: 'EVE', method: 'cvs', now: at('2026-03-04', '23:59:59') });
  await shop.notifyPayment(order, { ref: 'MIDNIGHT', now: at('2026-03-05', '00:00:00') });
  await shop.ship(order, { now: at('2026-03-05', '10:00:00') });
  await shop.refundOk(order, { 'T-A': 1 }, { now: at('2026-03-06', '07:59:59') });
  const day = async (date, rows) => assertRevenue(await revenue(shop, date), rows);
  await day('2026-03-04', [['2026-03-04', '23:59:59', '付款', other.order_no, 'EVE', '超商代碼', 1000, 0, 0, 1000, 0]]);
  await day('2026-03-05', [['2026-03-05', '00:00:00', '付款', order.order_no, 'MIDNIGHT', '信用卡', 2000, 0, 0, 2000, 0]]);
  await day('2026-03-06', [['2026-03-06', '07:59:59', '退款', order.order_no, `${order.order_no}-R1`, '信用卡', -1000, 0, 0, -1000, 0]]);
});

test('revenue: a day without transactions has only the header, also when unpaid orders were cancelled', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 1000);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  await shop.placeOrder('ben', { 'T-A': 1 });
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'amy' });
  shop.cli(['expire'], { now: at('11:00:00') });
  assertRevenue(await revenue(shop, '2026-03-02'), []);
});

test('revenue: every row adds up and the total equals what the payment provider took minus refunds', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-7', 7);
  await shop.addProduct('T-333', 333, { category: 'paper' });
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.addCoupon('P13', 'percent', 13);
  await shop.addCoupon('F55', 'fixed', 55);
  let provider = 0;
  const pay = async (...args) => {
    const order = await shop.paidOrder(...args);
    provider += order.total;
    return order;
  };
  const refund = async (order, items) => {
    const view = await shop.refundOk(order, items);
    provider -= view.refunds.at(-1).amount;
  };
  const one = await pay('amy', { 'T-7': 9, 'T-333': 2 }, { coupon: 'P13' });
  const two = await pay('ben', { 'T-7': 3, 'T-333': 1, 'T-G': 1 }, { coupon: 'F55', method: 'cvs' });
  await pay('ben', { 'T-G': 1 }, { method: 'atm' });
  await refund(one, { 'T-7': 4 });
  await refund(one, { 'T-7': 1, 'T-333': 1 });
  await refund(two, { 'T-7': 3, 'T-333': 1, 'T-G': 1 });
  const rows = table((await shop.csv('/reports/revenue?date=2026-03-02')).text);
  assert.equal(rows.length, 6);
  for (const row of rows) {
    const [goods, discount, shipping, net, gifts] = ['商品金額', '折扣金額', '運費', '實收金額', '禮物卡金額'].map((name) => Number(row[name]));
    assert.equal(goods - discount + shipping, net, JSON.stringify(row));
    const sign = row.交易類型 === '付款' ? 1 : -1;
    assert.ok([goods, discount, shipping, net, gifts].every((value) => Number.isInteger(value) && value * sign >= 0), JSON.stringify(row));
  }
  assert.equal(sum(rows.map((row) => Number(row.實收金額))), provider);
});

test('revenue: the command writes the same bytes to a file and to the screen as the API', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  await shop.paidOrder('amy', { 'T-A': 2 });
  const expected = await revenue(shop, '2026-03-02');
  const file = join(shop.folder, 'revenue.csv');
  assert.equal(shop.cli(['revenue', '--date', '2026-03-02', '--out', file]).status, 0);
  assert.ok(readFileSync(file).equals(expected));
  assert.ok(shop.cli(['revenue', '--date', '2026-03-02']).bytes.equals(expected));
  assertRevenue(expected, [
    ['2026-03-02', '10:00:00', '付款', '20260302-0001', 'PAY-20260302-0001', '信用卡', 90, 0, 80, 170, 0],
  ]);
});

test('sales: net sales per category over a range of days, both ends included', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 50);
  await shop.addProduct('T-PAP', 200, { category: 'paper' });
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.addCoupon('TEN', 'percent', 10);
  await shop.paidOrder('ben', { 'T-PEN': 1 }, { now: at('2026-03-09', '23:59:59') });
  const order = await shop.paidOrder('amy', { 'T-PEN': 4, 'T-PAP': 1 }, { coupon: 'TEN', now: at('2026-03-10', '00:00:00') });
  await shop.paidOrder('ben', { 'T-G': 1 }, { now: at('2026-03-12', '23:59:59') });
  await shop.refundOk(order, { 'T-PEN': 1 }, { now: at('2026-03-11', '12:00:00') });
  await shop.paidOrder('ben', { 'T-PEN': 1 }, { now: at('2026-03-13', '00:00:00') });
  const { text, bytes } = await shop.csv('/reports/sales?from=2026-03-10&to=2026-03-12');
  const rows = Object.fromEntries(table(text).map((row) => [
    row.分類, ['售出件數', '退款件數', '商品金額', '折扣金額', '銷售淨額'].map((name) => (row[name] === '' ? null : Number(row[name]))),
  ]));
  assert.deepEqual(rows.筆類, [4, 1, 150, 15, 135]);
  assert.deepEqual(rows.紙品, [1, 0, 200, 20, 180]);
  assert.deepEqual(rows.桌上用品, [0, 0, 0, 0, 0]);
  assert.deepEqual(rows.禮物卡, [1, 0, 500, 0, 500]);
  assert.equal(rows.運費.at(-1), 80);
  assert.deepEqual(rows.合計, [6, 1, 850, 35, 895]);
  assert.ok(shop.cli(['sales', '--from', '2026-03-10', '--to', '2026-03-12']).bytes.equals(bytes));
});

test('picking: lists what is left to pack of paid orders, without gift cards', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45, { name: '黑筆, 0.38 "細"' });
  await shop.addProduct('T-B', 160);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  await shop.placeOrder('ben', { 'T-A': 1 });
  const shipped = await shop.paidOrder('ben', { 'T-A': 1 });
  await shop.ship(shipped);
  const cancelled = await shop.paidOrder('ben', { 'T-B': 1 });
  await shop.ok('POST', `/orders/${cancelled.order_no}/cancel`, { as: 'admin', body: { reason: '缺貨' } });
  const order = await shop.paidOrder('amy', { 'T-A': 3, 'T-B': 1, 'T-G': 1 });
  await shop.refundOk(order, { 'T-A': 1, 'T-B': 1 });
  const { text, bytes } = await shop.csv('/reports/picking', { as: 'support' });
  const rows = table(text).map((row) => ['訂單編號', '收件人', '電話', '地址', '商品編號', '商品名稱', '數量'].map((name) => row[name]));
  assert.deepEqual(rows, [[order.order_no, DELIVERY.recipient, DELIVERY.phone, DELIVERY.address, 'T-A', '黑筆, 0.38 "細"', '2']]);
  assert.ok(shop.cli(['picking']).bytes.equals(bytes));
});

test('reports: revenue and sales are for admins, the picking list for support and admins', async (t) => {
  const shop = await startShop(t);
  for (const path of ['/reports/revenue?date=2026-03-02', '/reports/sales?from=2026-03-01&to=2026-03-31']) {
    for (const as of [undefined, 'amy', 'support']) refused(await shop.call('GET', path, { as }), NO_ACCESS);
    await shop.csv(path);
  }
  for (const as of [undefined, 'amy']) refused(await shop.call('GET', '/reports/picking', { as }), NO_ACCESS);
  await shop.csv('/reports/picking', { as: 'support' });
  await shop.csv('/reports/picking', { as: 'admin' });
});
