import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyBoard, execute } from '../src/index.js';

test('a finished task leaves the list', () => {
  let { board } = execute(emptyBoard(), ['add', 'Buy', 'milk']);
  ({ board } = execute(board, ['add', 'Call Sam']));
  ({ board } = execute(board, ['done', '1']));
  assert.equal(execute(board, ['list']).output, '2. Call Sam');
});
