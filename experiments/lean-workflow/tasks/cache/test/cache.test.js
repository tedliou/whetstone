import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/index.js';

test('a value is loaded again after the ttl', async () => {
  let time = 0;
  let loads = 0;
  const cache = createCache({ load: async () => ++loads, ttl: 100, now: () => time });
  assert.equal(await cache.get('a'), 1);
  time = 99;
  assert.equal(await cache.get('a'), 1);
  time = 100;
  assert.equal(await cache.get('a'), 2);
});
