import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const load = (p) => import(pathToFileURL(join(process.env.REPO, p)));

const { parkingFee } = await load('src/index.js');
const d = (s) => new Date(s + 'Z');
const f = (a, b, o) => parkingFee(d(a), d(b), o);
const cases = [
  ['R1 90 minutes', '2026-03-02T09:00:00', '2026-03-02T10:30:00', undefined, 80],
  ['R2 15 minutes free', '2026-03-02T09:00:00', '2026-03-02T09:15:00', undefined, 0],
  ['R2 16 minutes', '2026-03-02T09:00:00', '2026-03-02T09:16:00', undefined, 40],
  ['R2 one second over 15 minutes', '2026-03-02T09:00:00', '2026-03-02T09:15:01', undefined, 40],
  ['R2 zero length', '2026-03-02T09:00:00', '2026-03-02T09:00:00', undefined, 0],
  ['R2 grace across midnight', '2026-03-02T23:50:00', '2026-03-03T00:05:00', undefined, 0],
  ['R3 60 minutes', '2026-03-02T09:00:00', '2026-03-02T10:00:00', undefined, 40],
  ['R3 61 minutes', '2026-03-02T09:00:00', '2026-03-02T10:01:00', undefined, 80],
  ['R4 cap', '2026-03-02T08:00:00', '2026-03-02T20:00:00', undefined, 200],
  ['R4 hour belongs to the day it starts in', '2026-03-02T19:30:00', '2026-03-03T00:30:00', undefined, 200],
  ['R4 six hours from 18:30, sixth starts 23:30', '2026-03-02T18:30:00', '2026-03-03T00:15:00', undefined, 200],
  ['R5 overnight', '2026-03-02T20:00:00', '2026-03-03T06:00:00', undefined, 360],
  ['R5 exit at midnight adds no day', '2026-03-02T22:00:00', '2026-03-03T00:00:00', undefined, 80],
  ['R5 three days', '2026-03-02T00:00:00', '2026-03-05T00:00:00', undefined, 600],
  ['R5 23:30 to 00:45', '2026-03-02T23:30:00', '2026-03-03T00:45:00', undefined, 80],
  ['R6 member', '2026-03-02T09:00:00', '2026-03-02T10:00:00', { member: true }, 36],
  ['R6 member after cap', '2026-03-02T08:00:00', '2026-03-02T20:00:00', { member: true }, 180],
  ['R6 member false', '2026-03-02T09:00:00', '2026-03-02T10:00:00', { member: false }, 40],
];
for (const [n, a, b, o, want] of cases) test(n, () => assert.equal(f(a, b, o), want));
test('R7 exit before entry', () => assert.throws(() => f('2026-03-02T10:00:00', '2026-03-02T09:00:00'), RangeError));
