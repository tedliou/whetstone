import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const load = (p) => import(pathToFileURL(join(process.env.REPO, p)));

const { revenueReport, exportCsv } = await load('src/index.js');
const o = (id, placedAt, status = 'paid') => ({ id, placedAt, amount: 10, status });
const orders = [o('before', '2026-02-28T23:59:59.999Z'), o('first', '2026-03-01T00:00:00Z'), o('last', '2026-03-31T18:20:00Z'), o('end', '2026-03-31T23:59:59.999Z'), o('after', '2026-04-01T00:00:00Z')];
const ids = (opt) => exportCsv(orders, opt).split('\n').slice(1).map((l) => l.split(',')[0]);
test('R1 last day in the report', () => assert.equal(revenueReport(orders, '2026-03-01', '2026-03-31').count, 3));
test('R1 one-day range', () => assert.equal(revenueReport(orders, '2026-03-31', '2026-03-31').count, 2));
test('R1 byDay', () => assert.equal(revenueReport(orders, '2026-03-01', '2026-03-31').byDay['2026-03-31'], 20));
test('R1 last day of the year', () => assert.equal(revenueReport([o('x', '2026-12-31T23:59:59.500Z')], '2026-12-01', '2026-12-31').count, 1));
test('R2 export has the same days', () => assert.deepEqual(ids({ from: '2026-03-01', to: '2026-03-31' }), ['first', 'last', 'end']));
test('R2 export one-day range', () => assert.deepEqual(ids({ from: '2026-03-31', to: '2026-03-31' }), ['last', 'end']));
test('R2 export only from', () => assert.deepEqual(ids({ from: '2026-03-31' }), ['last', 'end', 'after']));
test('R2 export only to', () => assert.deepEqual(ids({ to: '2026-02-28' }), ['before']));
test('R2 export without a range', () => assert.equal(ids().length, 5));
