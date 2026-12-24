import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revenueReport, exportCsv } from '../src/index.js';

const orders = [
  { id: 'a', placedAt: '2026-03-01T10:00:00Z', amount: 100, status: 'paid' },
  { id: 'b', placedAt: '2026-03-02T10:00:00Z', amount: 50, status: 'refunded' },
  { id: 'c', placedAt: '2026-03-03T10:00:00Z', amount: 70, status: 'paid' },
  { id: 'd', placedAt: '2026-04-01T10:00:00Z', amount: 30, status: 'paid' },
];

test('the report adds up paid orders in the range', () => {
  const report = revenueReport(orders, '2026-03-01', '2026-03-31');
  assert.deepEqual(report, {
    total: 170,
    count: 2,
    byDay: { '2026-03-01': 100, '2026-03-03': 70 },
  });
});

test('the export without a range has every order', () => {
  assert.equal(exportCsv(orders).split('\n').length, 5);
});
