import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings } from '../src/index.js';

test('saved values win over the defaults', () => {
  assert.deepEqual(loadSettings('{"tabSize":4,"nope":1}'), { ...loadSettings(''), tabSize: 4 });
});
