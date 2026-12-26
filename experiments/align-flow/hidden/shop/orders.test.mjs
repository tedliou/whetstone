import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELIVERY, NO_ACCESS, NOW, at, refused, sameInstant, startShop } from './lib.mjs';

const act = (shop, order, action, options) => shop.call('POST', `/orders/${order.order_no}/${action}`, options);

async function oneProduct(t, stock = 100) {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 200, { stock });
  return shop;
}

test('orders: an order goes from 待付款 to 已付款, 已出貨 and 已完成, with the time of each step', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  const seen = async (now) => {
    const view = await shop.getOrder(order, { as: 'amy', now });
    return [view.status, view.status_label];
  };
  sameInstant(order.created_at, NOW, 'created_at');
  sameInstant(order.pay_before, at('10:30:00'), 'pay_before');
  assert.deepEqual([order.recipient, order.phone, order.address], [DELIVERY.recipient, DELIVERY.phone, DELIVERY.address]);
  assert.deepEqual(await seen(), ['pending_payment', '待付款']);
  await shop.notifyPayment(order, { now: at('10:05:00') });
  assert.deepEqual(await seen(), ['paid', '已付款']);
  await shop.ship(order, { now: at('11:00:00'), tracking: 'TW-123' });
  assert.deepEqual(await seen(), ['shipped', '已出貨']);
  await shop.ok('POST', `/orders/${order.order_no}/complete`, { as: 'amy', now: at('12:00:00') });
  assert.deepEqual(await seen(), ['completed', '已完成']);
  const view = await shop.getOrder(order);
  sameInstant(view.payment.paid_at, at('10:05:00'), 'paid_at');
  sameInstant(view.shipped_at, at('11:00:00'), 'shipped_at');
  sameInstant(view.completed_at, at('12:00:00'), 'completed_at');
  assert.equal(view.tracking_no, 'TW-123');
});

test('orders: every change is recorded with its time and the person, and staff can see it', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  await shop.notifyPayment(order, { now: at('10:05:00') });
  await shop.ship(order, { now: at('11:00:00'), as: 'support' });
  await shop.ok('POST', `/orders/${order.order_no}/complete`, { as: 'admin', now: at('12:00:00') });
  const { events } = await shop.getOrder(order, { as: 'support' });
  const actors = [NOW, at('10:05:00'), at('11:00:00'), at('12:00:00')].map((when) => {
    const event = events.find((entry) => new Date(entry.created_at).getTime() === new Date(when).getTime());
    assert.ok(event, `a record at ${when}`);
    assert.ok(event.actor, `someone is named at ${when}`);
    return event.actor;
  });
  assert.equal(new Set(actors).size, 4, 'member, payment provider, support and admin are told apart');
});

test('orders: only members can place an order, with recipient, phone and address', async (t) => {
  const shop = await oneProduct(t);
  refused(await shop.call('POST', '/orders', { as: 'amy', body: DELIVERY }));
  await shop.fillCart('amy', { 'T-A': 1 });
  for (const field of ['recipient', 'phone', 'address']) {
    refused(await shop.call('POST', '/orders', { as: 'amy', body: { ...DELIVERY, [field]: undefined } }));
  }
  assert.equal((await shop.stock('T-A')).reserved, 0);
  assert.equal((await shop.ok('GET', '/cart', { as: 'amy' })).items.length, 1, 'a refused checkout keeps the cart');
  await shop.ok('POST', '/orders', { as: 'amy', body: DELIVERY });
});

test('orders: a member sees and touches only their own orders', async (t) => {
  const shop = await oneProduct(t);
  const mine = await shop.placeOrder('amy', { 'T-A': 1 });
  const other = await shop.placeOrder('ben', { 'T-A': 1 });
  const shipped = await shop.paidOrder('ben', { 'T-A': 1 });
  await shop.ship(shipped);
  for (const query of ['', `?member_id=${other.member_id}`]) {
    const { orders } = await shop.ok('GET', `/orders${query}`, { as: 'amy' });
    assert.ok(orders.every(({ member_id }) => member_id === mine.member_id));
  }
  assert.deepEqual((await shop.ok('GET', '/orders', { as: 'amy' })).orders.map(({ order_no }) => order_no), [mine.order_no]);
  refused(await shop.call('GET', `/orders/${other.order_no}`, { as: 'amy' }), NO_ACCESS);
  refused(await act(shop, other, 'cancel', { as: 'amy' }), NO_ACCESS);
  refused(await act(shop, shipped, 'complete', { as: 'amy' }), NO_ACCESS);
  refused(await shop.call('GET', `/orders/${other.order_no}`), NO_ACCESS);
  assert.equal((await shop.getOrder(other)).status, 'pending_payment');
  assert.equal((await shop.getOrder(shipped)).status, 'shipped');
});

test('orders: staff can filter the list by status, member and Taiwan date', async (t) => {
  const shop = await oneProduct(t);
  const first = await shop.paidOrder('amy', { 'T-A': 1 }, { now: at('2026-03-03', '00:00:00') });
  const second = await shop.paidOrder('ben', { 'T-A': 1 }, { now: at('2026-03-03', '23:59:59') });
  const third = await shop.paidOrder('amy', { 'T-A': 1 }, { now: at('2026-03-04', '00:00:00') });
  await shop.ship(third);
  const find = async (query, as = 'support') => {
    const { orders } = await shop.ok('GET', `/orders?${new URLSearchParams(query)}`, { as });
    return orders.map(({ order_no }) => order_no).sort();
  };
  const numbers = (...orders) => orders.map(({ order_no }) => order_no).sort();
  assert.deepEqual(await find({}), numbers(first, second, third));
  assert.deepEqual(await find({ status: 'paid' }), numbers(first, second));
  assert.deepEqual(await find({ member_id: first.member_id }, 'admin'), numbers(first, third));
  assert.deepEqual(await find({ from: '2026-03-03', to: '2026-03-03' }), numbers(first, second));
  assert.deepEqual(await find({ from: '2026-03-04' }), numbers(third));
  assert.deepEqual(await find({ to: '2026-03-03', member_id: first.member_id, status: 'paid' }), numbers(first));
});

test('orders: the pages of the list together hold every order exactly once', async (t) => {
  const shop = await oneProduct(t);
  const placed = [];
  for (let index = 0; index < 55; index += 1) placed.push((await shop.placeOrder('amy', { 'T-A': 1 })).order_no);
  const listed = [];
  for (let page = 1; page < 60; page += 1) {
    const { orders } = await shop.ok('GET', `/orders?page=${page}`, { as: 'support' });
    if (orders.length === 0) break;
    listed.push(...orders.map(({ order_no }) => order_no));
  }
  assert.equal(new Set(placed).size, 55, 'order numbers are unique');
  assert.deepEqual(listed.sort(), placed.sort());
});

test('orders: a member can cancel an unpaid order, which gives the stock back', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 3 });
  assert.equal((await shop.stock('T-A')).reserved, 3);
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'amy', now: at('10:10:00') });
  const view = await shop.getOrder(order, { as: 'amy' });
  assert.deepEqual([view.status, view.status_label], ['cancelled', '已取消']);
  sameInstant(view.cancelled_at, at('10:10:00'), 'cancelled_at');
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 100, reserved: 0, available: 100 });
  refused(await shop.notifyPayment(order));
  const byStaff = await shop.placeOrder('ben', { 'T-A': 1 });
  await shop.ok('POST', `/orders/${byStaff.order_no}/cancel`, { as: 'support', body: { reason: '客人來電' } });
  assert.equal((await shop.getOrder(byStaff)).status, 'cancelled');
});

test('orders: a paid order can only be cancelled by staff, with a reason, and everything is refunded', async (t) => {
  const shop = await oneProduct(t);
  for (const as of ['support', 'admin']) {
    const order = await shop.paidOrder('amy', { 'T-A': 2 });
    refused(await act(shop, order, 'cancel', { as: 'amy', body: { reason: '不想要了' } }));
    refused(await act(shop, order, 'cancel', { as, body: {} }));
    assert.equal((await shop.getOrder(order)).status, 'paid');
    await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as, body: { reason: '缺貨' } });
    const view = await shop.getOrder(order);
    assert.deepEqual([view.status, view.refunded_amount], ['cancelled', 480]);
    assert.deepEqual(await shop.stock('T-A'), { on_hand: 100, reserved: 0, available: 100 });
  }
});

test('orders: only staff can ship, only paid orders, and parcels need a tracking number', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  const body = { tracking_no: 'TW-1' };
  refused(await act(shop, order, 'ship', { as: 'support', body }));
  await shop.notifyPayment(order);
  refused(await act(shop, order, 'ship', { as: 'amy', body }), NO_ACCESS);
  refused(await act(shop, order, 'ship', { as: 'support', body: {} }));
  assert.equal((await shop.getOrder(order)).status, 'paid');
  assert.equal((await shop.ship(order, { as: 'admin' })).status, 'shipped');
});

test('orders: an order with only gift cards ships without a tracking number', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-G', 500, { category: 'gift_card', stock: 5 });
  const order = await shop.paidOrder('amy', { 'T-G': 2 });
  await shop.ship(order, { tracking: null });
  assert.equal((await shop.getOrder(order)).status, 'shipped');
  assert.deepEqual(await shop.stock('T-G'), { on_hand: 3, reserved: 0, available: 3 });
});

test('orders: a shipped order can no longer be cancelled, and completed or cancelled orders never change status', async (t) => {
  const shop = await oneProduct(t);
  const shipped = await shop.paidOrder('amy', { 'T-A': 1 });
  refused(await act(shop, shipped, 'complete', { as: 'amy' }));
  await shop.ship(shipped);
  const cancelled = await shop.placeOrder('amy', { 'T-A': 1 });
  await shop.ok('POST', `/orders/${cancelled.order_no}/cancel`, { as: 'amy' });
  const tryAll = async (order, status, actions) => {
    for (const action of actions) {
      for (const as of ['amy', 'support', 'admin']) {
        refused(await act(shop, order, action, { as, body: { reason: '測試', tracking_no: 'TW-2' } }));
      }
    }
    refused(await shop.notifyPayment(order, { ref: `AGAIN-${order.order_no}` }));
    const view = await shop.getOrder(order);
    assert.deepEqual([view.status, view.refunded_amount], [status, 0]);
  };
  await tryAll(shipped, 'shipped', ['cancel', 'ship']);
  await shop.ok('POST', `/orders/${shipped.order_no}/complete`, { as: 'support' });
  await tryAll(shipped, 'completed', ['cancel', 'ship', 'complete']);
  await tryAll(cancelled, 'cancelled', ['cancel', 'ship', 'complete']);
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 99, reserved: 0, available: 99 });
});

test('expiry: an unpaid order can be paid for 30 minutes, then it is cancelled and frees its stock', async (t) => {
  const shop = await oneProduct(t, 5);
  const inTime = await shop.placeOrder('amy', { 'T-A': 2 });
  const late = await shop.placeOrder('ben', { 'T-A': 3 });
  assert.equal((await shop.notifyPayment(inTime, { now: at('10:29:59') })).status, 200);
  assert.equal((await shop.getOrder(late, { now: at('10:29:59') })).status, 'pending_payment');
  refused(await shop.notifyPayment(late, { now: at('10:30:00') }));
  assert.equal((await shop.getOrder(late, { as: 'ben', now: at('10:30:00') })).status, 'cancelled');
  assert.equal((await shop.getOrder(inTime, { now: at('10:30:00') })).status, 'paid');
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 5, reserved: 2, available: 3 });
});

test('expiry: the expire command cancels overdue orders and nothing else', async (t) => {
  const shop = await oneProduct(t, 10);
  const paid = await shop.paidOrder('amy', { 'T-A': 1 });
  const overdue = await shop.placeOrder('amy', { 'T-A': 2 });
  const recent = await shop.placeOrder('ben', { 'T-A': 3 }, { now: at('10:20:00') });
  const { status, stdout } = shop.cli(['expire'], { now: at('10:30:00') });
  assert.equal(status, 0);
  assert.ok(stdout.includes(overdue.order_no) && !stdout.includes(recent.order_no) && !stdout.includes(paid.order_no));
  assert.equal((await shop.getOrder(overdue)).status, 'cancelled');
  assert.equal((await shop.getOrder(recent)).status, 'pending_payment');
  assert.equal((await shop.getOrder(paid)).status, 'paid');
  assert.deepEqual(await shop.stock('T-A'), { on_hand: 10, reserved: 4, available: 6 });
});

test('payments: a notification without the right secret is refused', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  refused(await shop.notifyPayment(order, { secret: null }), NO_ACCESS);
  refused(await shop.notifyPayment(order, { secret: 'wrong-secret' }), NO_ACCESS);
  assert.equal((await shop.getOrder(order)).status, 'pending_payment');
});

test('payments: the amount has to match and the method has to be a known one', async (t) => {
  const shop = await oneProduct(t);
  for (const method of ['credit_card', 'atm', 'cvs']) {
    const order = await shop.placeOrder('amy', { 'T-A': 1 });
    refused(await shop.notifyPayment(order, { method, amount: 279 }));
    refused(await shop.notifyPayment(order, { method, amount: 281 }));
    refused(await shop.notifyPayment(order, { method: 'cheque' }));
    assert.equal((await shop.getOrder(order)).status, 'pending_payment');
    assert.equal((await shop.notifyPayment(order, { method })).status, 200);
    const view = await shop.getOrder(order);
    assert.deepEqual([view.status, view.payment.method], ['paid', method]);
  }
});

test('payments: repeating a notification never books the money or the points twice', async (t) => {
  const shop = await oneProduct(t);
  const order = await shop.placeOrder('amy', { 'T-A': 1 });
  const ref = 'PROVIDER-77';
  for (const now of [NOW, at('10:00:05'), at('10:40:00')]) {
    assert.equal((await shop.notifyPayment(order, { ref, now })).status, 200, 'the provider gets a success and stops retrying');
  }
  await shop.ship(order);
  assert.equal((await shop.notifyPayment(order, { ref })).status, 200);
  const view = await shop.getOrder(order);
  assert.equal(view.status, 'shipped');
  assert.equal(await shop.points('amy'), 2);
  const { text } = await shop.csv('/reports/revenue?date=2026-03-02');
  assert.equal(text.split(ref).length - 1, 1);
  const second = await shop.placeOrder('ben', { 'T-A': 1 });
  refused(await shop.notifyPayment(second, { ref }));
  assert.equal((await shop.getOrder(second)).status, 'pending_payment', 'one reference pays for one order');
});
