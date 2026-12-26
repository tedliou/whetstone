import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallClock } from '../src/index.js';

test('the wall clock follows the time zone', () => {
  const at = wallClock(new Date('2026-07-01T23:30:00Z'), 'Asia/Tokyo');
  assert.deepEqual(at, { year: 2026, month: 7, day: 2, hour: 8, minute: 30, second: 0, weekday: 4 });
});
