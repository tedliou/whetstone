import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_ACCESS, refused, startShop } from './lib.mjs';

async function memberId(shop, as) {
  return (await shop.ok('GET', '/me', { as })).id;
}

test('points: a payment earns one point per full NT$100 paid, shipping and gift cards included', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-120', 120);
  await shop.addProduct('T-119', 119);
  await shop.addProduct('T-G', 500, { category: 'gift_card' });
  const order = await shop.placeOrder('amy', { 'T-120': 1 });
  assert.equal(await shop.points('amy'), 0, 'nothing before payment');
  await shop.notifyPayment(order);
  assert.equal(await shop.points('amy'), 2, '120 + 80 shipping');
  await shop.paidOrder('amy', { 'T-119': 1 });
  assert.equal(await shop.points('amy'), 3, '199 earns 1');
  await shop.paidOrder('amy', { 'T-G': 1 });
  assert.equal(await shop.points('amy'), 8);
  assert.equal((await shop.ok('GET', '/me', { as: 'amy' })).points, 8);
});

test('points: after a refund the order keeps the points of the amount that is left', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 110);
  const order = await shop.paidOrder('amy', { 'T-A': 3 });
  assert.equal(order.total, 410);
  const seen = [await shop.points('amy')];
  for (let left = 3; left > 1; left -= 1) {
    await shop.refundOk(order, { 'T-A': 1 });
    seen.push(await shop.points('amy'));
  }
  await shop.ok('POST', `/orders/${order.order_no}/cancel`, { as: 'support', body: { reason: '缺貨' } });
  seen.push(await shop.points('amy'));
  assert.deepEqual(seen, [4, 3, 1, 0]); // 410, 300, 190, 0
});

test('points: an admin adjusts points with a reason and never below zero', async (t) => {
  const shop = await startShop(t);
  const id = await memberId(shop, 'amy');
  const adjust = (as, body) => shop.call('POST', `/members/${id}/points`, { as, body });
  refused(await adjust('admin', { delta: 5 }));
  assert.equal((await adjust('admin', { delta: 5, reason: '活動補點' })).status, 200);
  refused(await adjust('admin', { delta: -6, reason: '兌換' }));
  for (const as of [undefined, 'amy', 'support']) refused(await adjust(as, { delta: 1, reason: '補點' }), NO_ACCESS);
  assert.equal(await shop.points('amy'), 5);
  assert.equal((await adjust('admin', { delta: -5, reason: '兌換杯子' })).status, 200);
  const { balance, entries } = await shop.ok('GET', '/me/points', { as: 'amy' });
  assert.equal(balance, 0);
  assert.deepEqual(entries.map(({ delta, reason }) => [delta, reason]).sort(), [[-5, '兌換杯子'], [5, '活動補點']]);
});

test('points: the balance can become negative when a refund comes after points were redeemed', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 1000);
  const order = await shop.paidOrder('amy', { 'T-A': 1 });
  const id = await memberId(shop, 'amy');
  await shop.ok('POST', `/members/${id}/points`, { as: 'admin', body: { delta: -8, reason: '兌換贈品' } });
  await shop.ship(order);
  await shop.refundOk(order, { 'T-A': 1 });
  assert.equal(await shop.points('amy'), -8);
});

test('members: a member sees their own profile and points, staff can see the points of any member', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 1000);
  await shop.paidOrder('amy', { 'T-A': 1 });
  const id = await memberId(shop, 'amy');
  assert.notEqual(await memberId(shop, 'ben'), id);
  assert.equal(await shop.points('ben'), 0);
  for (const as of ['support', 'admin']) {
    const { balance, entries } = await shop.ok('GET', `/members/${id}/points`, { as });
    assert.deepEqual([balance, entries.length, entries[0].delta], [10, 1, 10]);
  }
  for (const as of [undefined, 'amy', 'ben']) refused(await shop.call('GET', `/members/${id}/points`, { as }), NO_ACCESS);
  for (const as of [undefined, 'support', 'admin']) refused(await shop.call('GET', '/me/points', { as }), NO_ACCESS);
});
