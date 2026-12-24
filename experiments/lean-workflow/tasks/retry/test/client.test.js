import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getJson } from '../src/index.js';

test('a 404 is thrown as an HttpError with its status', async () => {
  const fetch = async () => new Response('', { status: 404 });
  await assert.rejects(getJson('https://api.test/x', { fetch }), { name: 'HttpError', status: 404 });
});
