import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, addMark, select, type } from '../src/index.js';

test('a mark moves with the text before it', () => {
  let doc = addMark(createDocument('hello world'), { name: 'hit', start: 6, end: 11 });
  doc = type(select(doc, 0), 'Oh, ');
  assert.deepEqual(doc.marks, [{ name: 'hit', start: 10, end: 15 }]);
});
