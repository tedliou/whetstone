import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesBetween } from '../src/index.js';

test('a started minute counts as a whole minute', () => {
  const start = new Date('2026-03-02T09:00:00Z');
  assert.equal(minutesBetween(start, new Date('2026-03-02T09:10:01Z')), 11);
});
