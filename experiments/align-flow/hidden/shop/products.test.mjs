import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_ACCESS, refused, startShop } from './lib.mjs';

test('products: visitors see products on sale with the sellable quantity but no stock figures', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { stock: 10, name: '測試筆' });
  await shop.placeOrder('amy', { 'T-PEN': 3 });
  for (const as of [undefined, 'amy']) {
    const one = await shop.ok('GET', '/products/T-PEN', { as });
    assert.deepEqual([one.sku, one.name, one.category, one.price, one.available], ['T-PEN', '測試筆', 'pen', 45, 7]);
    const listed = (await shop.ok('GET', '/products', { as })).products.find(({ sku }) => sku === 'T-PEN');
    assert.equal(listed.available, 7);
    for (const product of [one, listed]) {
      assert.equal(product.on_hand, undefined);
      assert.equal(product.reserved, undefined);
    }
  }
});

test('products: support and admin also see stock, reserved quantity and products off sale', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-ON', 45, { stock: 10 });
  await shop.addProduct('T-OFF', 45, { stock: 4 });
  await shop.placeOrder('amy', { 'T-ON': 3 });
  await shop.ok('PATCH', '/products/T-OFF', { as: 'admin', body: { active: false } });
  for (const as of ['support', 'admin']) {
    const { products } = await shop.ok('GET', '/products', { as });
    const on = products.find(({ sku }) => sku === 'T-ON');
    assert.deepEqual([on.on_hand, on.reserved, on.available], [10, 3, 7]);
    assert.equal(products.find(({ sku }) => sku === 'T-OFF').active, false);
    assert.equal((await shop.ok('GET', '/products/T-OFF', { as })).on_hand, 4);
  }
  for (const as of [undefined, 'amy']) {
    const { products } = await shop.ok('GET', '/products', { as });
    assert.ok(!products.some(({ sku }) => sku === 'T-OFF'));
    refused(await shop.call('GET', '/products/T-OFF', { as }), 404);
  }
});

test('products: the list can be filtered by category and by a word in the name', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-A', 10, { name: '驗收甲筆' });
  await shop.addProduct('T-B', 10, { name: '驗收乙紙', category: 'paper' });
  await shop.addProduct('T-C', 10, { name: '驗收乙卡', category: 'gift_card' });
  const find = async (query) => {
    const { products } = await shop.ok('GET', `/products?${new URLSearchParams(query)}`);
    return products.map(({ sku }) => sku).filter((sku) => sku.startsWith('T-')).sort();
  };
  assert.deepEqual(await find({ category: 'paper' }), ['T-B']);
  assert.deepEqual(await find({ q: '驗收乙' }), ['T-B', 'T-C']);
  assert.deepEqual(await find({ q: '驗收乙', category: 'gift_card' }), ['T-C']);
  assert.deepEqual(await find({ q: '沒有這種東西' }), []);
});

test('products: only an admin can add a product, change it or adjust its stock', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { stock: 10 });
  for (const as of [undefined, 'amy', 'support']) {
    const body = { sku: 'T-NEW', name: '新商品', category: 'pen', price: 10, stock: 1 };
    refused(await shop.call('POST', '/products', { as, body }), NO_ACCESS);
    refused(await shop.call('PATCH', '/products/T-PEN', { as, body: { price: 1 } }), NO_ACCESS);
    refused(await shop.call('POST', '/products/T-PEN/stock', { as, body: { delta: 5, reason: '盤點' } }), NO_ACCESS);
  }
  refused(await shop.call('GET', '/products/T-NEW', { as: 'admin' }), 404);
  const product = await shop.ok('GET', '/products/T-PEN', { as: 'admin' });
  assert.deepEqual([product.price, product.on_hand], [45, 10]);
});

test('products: name, price and sale status can change, the category cannot', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45);
  refused(await shop.call('PATCH', '/products/T-PEN', { as: 'admin', body: { category: 'paper' } }));
  await shop.ok('PATCH', '/products/T-PEN', { as: 'admin', body: { name: '新名字', price: 50 } });
  const product = await shop.ok('GET', '/products/T-PEN');
  assert.deepEqual([product.name, product.price, product.category], ['新名字', 50, 'pen']);
});

test('products: a price has to be a whole number of dollars', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45);
  refused(await shop.call('PATCH', '/products/T-PEN', { as: 'admin', body: { price: 45.5 } }));
  refused(await shop.call('POST', '/products', { as: 'admin', body: { sku: 'T-BAD', name: '壞價格', category: 'pen', price: 9.9, stock: 1 } }));
  assert.equal((await shop.ok('GET', '/products/T-PEN')).price, 45);
});

test('products: a stock adjustment needs a reason and cannot go below the reserved quantity', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { stock: 10 });
  await shop.placeOrder('amy', { 'T-PEN': 4 });
  const adjust = (body) => shop.call('POST', '/products/T-PEN/stock', { as: 'admin', body });
  refused(await adjust({ delta: 5 }));
  refused(await adjust({ delta: 5, reason: '  ' }));
  refused(await adjust({ delta: -7, reason: '盤點' }));
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 10, reserved: 4, available: 6 });
  assert.equal((await adjust({ delta: -6, reason: '盤點' })).status, 200);
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 4, reserved: 4, available: 0 });
  assert.equal((await adjust({ delta: 3, reason: '進貨' })).status, 200);
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 7, reserved: 4, available: 3 });
});

test('products: checkout reserves stock and shipping takes it out of stock and reserved together', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { stock: 10 });
  const order = await shop.placeOrder('amy', { 'T-PEN': 3 });
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 10, reserved: 3, available: 7 });
  await shop.notifyPayment(order);
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 10, reserved: 3, available: 7 });
  await shop.ship(order);
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 7, reserved: 0, available: 7 });
});

test('products: a product taken off sale blocks checkout from a cart but not an existing order', async (t) => {
  const shop = await startShop(t);
  await shop.addProduct('T-PEN', 45, { stock: 10 });
  const order = await shop.placeOrder('ben', { 'T-PEN': 2 });
  await shop.fillCart('amy', { 'T-PEN': 1 });
  await shop.ok('PATCH', '/products/T-PEN', { as: 'admin', body: { active: false } });
  refused(await shop.call('POST', '/orders', { as: 'amy', body: { recipient: '甲', phone: '09', address: '乙' } }));
  assert.equal((await shop.notifyPayment(order)).status, 200);
  await shop.ship(order);
  assert.equal((await shop.ok('POST', `/orders/${order.order_no}/complete`, { as: 'ben' })).status, 'completed');
  assert.deepEqual(await shop.stock('T-PEN'), { on_hand: 8, reserved: 0, available: 8 });
});
