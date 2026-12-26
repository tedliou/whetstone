import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const load = (p) => import(pathToFileURL(join(process.env.REPO, p)));

const { loadSettings, renderPanel, toCss } = await load('src/index.js');
const input = (h, n) => h.match(new RegExp(`<input[^>]*name="${n}"[^>]*>`))?.[0] ?? '';
test('defaults', () => { const s = loadSettings(''); assert.equal(s.lineHeight, 1.5); assert.equal(s.wordWrap, true); });
test('saved', () => { const s = loadSettings('{"lineHeight":2,"wordWrap":false}'); assert.equal(s.lineHeight, 2); assert.equal(s.wordWrap, false); });
test('css', () => { assert.match(toCss(loadSettings('')), /line-height: 1\.5;/); assert.match(toCss(loadSettings('')), /white-space: pre-wrap;/); const off = toCss(loadSettings('{"wordWrap":false}')); assert.match(off, /white-space: pre;/); assert.ok(!off.includes('pre-wrap')); });
test('css keeps the old rules', () => assert.match(toCss(loadSettings('')), /font-size: 14px;[\s\S]*tab-size: 2;/));
test('panel line height', () => { const h = renderPanel(loadSettings('')); assert.match(h, /Line height/); assert.match(input(h, 'lineHeight'), /type="number"/); assert.match(input(h, 'lineHeight'), /value="1\.5"/); });
test('panel checkbox', () => { const h = renderPanel(loadSettings('')); assert.match(h, /Wrap long lines/); assert.match(input(h, 'wordWrap'), /type="checkbox"/); assert.match(input(h, 'wordWrap'), /\bchecked\b/); assert.doesNotMatch(input(renderPanel(loadSettings('{"wordWrap":false}')), 'wordWrap'), /\bchecked\b/); });
test('old inputs unchanged', () => assert.match(renderPanel(loadSettings('')), /<label>Font size<input name="fontSize" type="number" value="14"><\/label>/));
