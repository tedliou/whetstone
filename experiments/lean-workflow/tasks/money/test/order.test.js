import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrder, invoiceText, salesCsv, saveOrders, loadOrders } from '../src/index.js';

test('an order adds tax to its lines', () => {
  const order = createOrder('A1', [{ sku: 'mug', quantity: 2 }]);
  assert.equal(order.subtotal, 25);
  assert.equal(order.total, 26.25);
});

test('the invoice shows the total with two decimals', () => {
  const text = invoiceText(createOrder('A1', [{ sku: 'mug', quantity: 2 }], { percentOff: 10 }));
  assert.match(text, /Total: \$23\.63/);
});

test('the export ends with the sum', () => {
  const orders = [createOrder('A1', [{ sku: 'mug', quantity: 2 }]), createOrder('A2', [{ sku: 'bag', quantity: 1 }])];
  assert.match(salesCsv(orders), /sum,68\.20$/);
});

test('saved orders load again', () => {
  const orders = [createOrder('A1', [{ sku: 'pen', quantity: 1 }])];
  assert.deepEqual(loadOrders(saveOrders(orders)), orders);
});
