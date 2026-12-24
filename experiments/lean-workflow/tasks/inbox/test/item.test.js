import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderItem } from '../src/item.js';

test('a title from a user cannot inject HTML', () => {
  const html = renderItem({ id: '1', title: '<img src=x>', read: true, at: '2026-03-02T09:00:00Z' });
  assert.ok(!html.includes('<img'));
});
