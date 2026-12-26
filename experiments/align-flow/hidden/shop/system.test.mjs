import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, refused, sameInstant, startShop, startServer } from './lib.mjs';

test('api: errors are JSON with a code and a message, also for bad input', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 45);
  refused(await shop.call('GET', '/orders/20990101-0001', { as: 'admin' }), 404);
  refused(await shop.call('GET', '/no-such-path'), 404);
  refused(await shop.call('PUT', '/cart/items/T-A', { as: 'amy', raw: '{broken' }));
  for (const qty of [0, -1, 1.5, '2', null]) refused(await shop.call('PUT', '/cart/items/T-A', { as: 'amy', body: { qty } }));
  refused(await shop.call('GET', '/reports/revenue?date=2026-02-30', { as: 'admin' }));
  assert.deepEqual((await shop.ok('GET', '/cart', { as: 'amy' })).items, []);
});

test('api: a missing or unknown token gets nothing that needs a login', async (t) => {
  const shop = await startShop(t);
  for (const as of [undefined, 'not-a-token']) {
    for (const path of ['/cart', '/orders', '/me', '/me/points', '/coupons', '/reports/picking']) {
      refused(await shop.call('GET', path, { as }), [401, 403]);
    }
  }
});

test('accounts: user-add prints a token that works with the role given', async (t) => {
  const shop = await startShop(t);
  const add = (role) => {
    const { status, stdout, stderr } = shop.cli(['user-add', '--name', `新${role}`, '--email', `${role}@new.example`, '--role', role]);
    assert.equal(status, 0, stderr);
    const token = /權杖[：:]?\s*(\S+)/.exec(stdout)?.[1];
    assert.ok(token, stdout);
    return token;
  };
  const [member, support, admin] = ['member', 'support', 'admin'].map(add);
  const me = await shop.ok('GET', '/me', { as: member });
  assert.deepEqual([me.name, me.email], ['新member', 'member@new.example']);
  await shop.ok('GET', '/cart', { as: member });
  await shop.ok('GET', '/coupons', { as: support });
  refused(await shop.call('GET', '/reports/revenue?date=2026-03-02', { as: support }), 403);
  await shop.csv('/reports/revenue?date=2026-03-02', { as: admin });
});

test('time: a time without a zone is Taiwan time, in SHOP_NOW and in X-Test-Now', async (t) => {
  const shop = await startShop(t, { now: '2026-03-07T00:10:00' });
  await shop.addProduct('T-A', 45);
  const first = await shop.placeOrder('amy', { 'T-A': 1 });
  sameInstant(first.created_at, at('2026-03-07', '00:10:00'));
  const second = await shop.placeOrder('amy', { 'T-A': 1 }, { now: '2026-03-08T00:20:00' });
  sameInstant(second.created_at, at('2026-03-08', '00:20:00'));
  const third = await shop.placeOrder('amy', { 'T-A': 1 }, { now: '2026-03-08T16:25:00Z' });
  sameInstant(third.created_at, at('2026-03-09', '00:25:00'));
});

test('time: X-Test-Now does nothing unless test mode is on', async (t) => {
  const setup = await startShop(t);
  await setup.addProduct('T-A', 45);
  await setup.stop();
  const shop = await startServer(t, { repo: process.env.REPO, dbPath: setup.dbPath, tokens: setup.tokens, testMode: false });
  const order = await shop.placeOrder('amy', { 'T-A': 1 }, { now: at('2030-01-01', '00:00:00') });
  sameInstant(order.created_at, at('10:00:00'));
});
