import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const m = await import(pathToFileURL(join(process.env.REPO, 'src/index.js')));

const U = (s) => new Date(s + 'Z');
const next = (e, after, tz = 'UTC') => m.nextRun(e, U(after), tz)?.toISOString().slice(0, 19) ?? null;
const run = (e, after, tz, n) => { const r = []; let t = U(after); for (let i = 0; i < n; i++) { t = m.nextRun(e, t, tz); if (!t) break; r.push(t.toISOString().slice(0, 16)); } return r; };
const B = 'Europe/Berlin';
const cases = [
  ['R1 strictly later', '0 9 * * *', '2026-03-02T09:00:00', 'UTC', '2026-03-03T09:00:00'],
  ['R1 seconds dropped', '* * * * *', '2026-03-02T09:00:30', 'UTC', '2026-03-02T09:01:00'],
  ['R1 one second before', '0 9 * * *', '2026-03-02T08:59:59', 'UTC', '2026-03-02T09:00:00'],
  ['R1 zone', '0 9 * * *', '2026-03-02T00:00:00', 'Asia/Tokyo', '2026-03-03T00:00:00'],
  ['R1 zone day before', '0 0 1 * *', '2026-03-02T00:00:00', 'America/New_York', '2026-04-01T04:00:00'],
  ['R1 half hour zone', '0 9 * * *', '2026-03-02T00:00:00', 'Asia/Kolkata', '2026-03-02T03:30:00'],
  ['R2 names, any case', '*/15 8-10 * JAN,jul Mon-fri', '2026-03-02T09:00:00', 'UTC', '2026-07-01T08:00:00'],
  ['R2 7 is Sunday', '0 0 * * 7', '2026-03-02T00:00:00', 'UTC', '2026-03-08T00:00:00'],
  ['R2 5-7', '0 0 * * 5-7', '2026-03-07T00:00:00', 'UTC', '2026-03-08T00:00:00'],
  ['R2 step in a range', '10-40/15 * * * *', '2026-03-02T09:25:00', 'UTC', '2026-03-02T09:40:00'],
  ['R2 list with a range', '5,20-22 * * * *', '2026-03-02T09:20:00', 'UTC', '2026-03-02T09:21:00'],
  ['R2 day step', '0 0 */10 * *', '2026-03-11T00:00:00', 'UTC', '2026-03-21T00:00:00'],
  ['R3 either day', '0 0 13 * 5', '2026-03-07T00:00:00', 'UTC', '2026-03-13T00:00:00'],
  ['R3 Friday not 13th', '0 0 13 * 5', '2026-03-13T00:00:00', 'UTC', '2026-03-20T00:00:00'],
  ['R3 13th not Friday', '0 0 13 * 5', '2026-04-10T00:00:00', 'UTC', '2026-04-13T00:00:00'],
  ['R3 only weekday', '0 0 * * 5', '2026-03-07T00:00:00', 'UTC', '2026-03-13T00:00:00'],
  ['R7 leap day', '0 0 29 2 *', '2026-03-02T00:00:00', 'UTC', '2028-02-29T00:00:00'],
];
for (const [n, e, a, tz, want] of cases) test(n, () => assert.equal(next(e, a, tz), want));
test('R7 never', () => { const t = Date.now(); assert.equal(m.nextRun('0 0 31 2 *', U('2026-03-02T00:00:00'), B), null); assert.ok(Date.now() - t < 3000); });
for (const [e, f] of [['61 * * * *', 'minute'], ['* 24 * * *', 'hour'], ['* * 0 * *', 'day'], ['* * * 13 *', 'month'], ['* * * * 8', 'weekday'], ['30-10 * * * *', 'minute'], ['*/0 * * * *', 'minute'], ['5/10 * * * *', 'minute'], ['1.5 * * * *', 'minute'], [',1 * * * *', 'minute'], ['* * * foo *', 'month'], ['jan * * * *', 'minute'], ['-1 * * * *', 'minute'], ['1-2-3 * * * *', 'minute']])
  test(`R4 ${e}`, () => assert.throws(() => m.nextRun(e, U('2026-03-02T00:00:00'), 'UTC'), (x) => new RegExp(f, 'i').test(x.message)));
test('R4 number of fields', () => { for (const e of ['* * * *', '* * * * * *', '']) assert.throws(() => m.nextRun(e, U('2026-03-02T00:00:00'), 'UTC')); });
test('R5 skipped day', () => assert.deepEqual(run('30 2 * * *', '2026-03-28T00:00', B, 2), ['2026-03-28T01:30', '2026-03-30T00:30']));
test('R5 star hour goes on', () => assert.deepEqual(run('30 * * * *', '2026-03-28T23:31', B, 3), ['2026-03-29T00:30', '2026-03-29T01:30', '2026-03-29T02:30']));
test('R5 step hour', () => assert.deepEqual(run('0 */2 * * *', '2026-03-28T23:30', B, 2), ['2026-03-29T02:00', '2026-03-29T04:00']));
test('R6 once', () => assert.deepEqual(run('30 2 * * *', '2026-10-24T12:00', B, 2), ['2026-10-25T00:30', '2026-10-26T01:30']));
test('R6 asked between the two', () => assert.equal(next('30 2 * * *', '2026-10-25T00:45:00', B), '2026-10-26T01:30:00'));
test('R6 several minutes, once each', () => assert.deepEqual(run('0,30 2 * * *', '2026-10-24T12:00', B, 3), ['2026-10-25T00:00', '2026-10-25T00:30', '2026-10-26T01:00']));
test('R6 star counts both', () => assert.deepEqual(run('30 * * * *', '2026-10-25T00:00', B, 3), ['2026-10-25T00:30', '2026-10-25T01:30', '2026-10-25T02:30']));
test('R6 New York', () => assert.deepEqual(run('15 1 * * *', '2026-11-01T00:00', 'America/New_York', 2), ['2026-11-01T05:15', '2026-11-02T06:15']));
