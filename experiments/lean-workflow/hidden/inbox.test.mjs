import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const load = (p) => import(pathToFileURL(join(process.env.REPO, p)));

const { renderInbox } = await load('src/inbox.js');
const now = new Date('2026-03-02T12:00:00Z');
const ago = (min) => new Date(now.getTime() - min * 60000).toISOString();
const item = (id, min, read = true, title = 'T' + id) => ({ id: String(id), title, read, at: ago(min) });
const ready = (items) => renderInbox({ status: 'ready', items }, now);
const badge = (h) => h.match(/<span[^>]*class="badge"[^>]*>([^<]*)<\/span>/);
const label = (h) => h.match(/aria-label="([^"]*)"/)?.[1];
const age = (min) => ready([item(1, min)]).match(/<time datetime="([^"]*)">([^<]*)<\/time>/);
test('R1 heading in every state', () => {
  for (const s of [{ status: 'loading' }, { status: 'error' }, { status: 'ready', items: [] }, { status: 'ready', items: [item(1, 1)] }]) {
    const h = renderInbox(s, now); assert.match(h, /<section class="inbox">/); assert.match(h, /<h2[^>]*>[\s\S]*Inbox[\s\S]*<\/h2>/);
  }
});
test('R2 loading', () => { const h = renderInbox({ status: 'loading', items: [] }, now); assert.match(h, /<p class="loading">Loading your notifications…<\/p>/); assert.ok(!badge(h) && !h.includes('<ul')); });
test('R2 loading hides old items', () => { const h = renderInbox({ status: 'loading', items: [item(1, 1, false)] }, now); assert.ok(!badge(h) && !h.includes('<ul')); });
test('R3 error', () => { const h = renderInbox({ status: 'error', error: 'timeout' }, now); assert.match(h, /<p class="error">/); assert.match(h, /timeout/); assert.match(h, /<button[^>]*data-action="retry"[^>]*>Try again<\/button>/); });
test('R3 error without text', () => { const h = renderInbox({ status: 'error' }, now); assert.ok(!/undefined|null/.test(h)); });
test('R3 untrusted error', () => assert.ok(!renderInbox({ status: 'error', error: '<script>x</script>' }, now).includes('<script>')));
test('R4 empty', () => { const h = ready([]); assert.match(h, /<p class="empty">/); assert.ok(!badge(h) && !h.includes('<ul')); });
test('R5 newest first', () => { const h = ready([item(1, 50), item(2, 5), item(3, 20)]); assert.ok(h.indexOf('data-id="2"') < h.indexOf('data-id="3"') && h.indexOf('data-id="3"') < h.indexOf('data-id="1"')); });
test('R5 input unchanged', () => { const a = [item(1, 50), item(2, 5)]; ready(a); assert.deepEqual(a.map((i) => i.id), ['1', '2']); });
test('R6 one unread', () => { const h = ready([item(1, 1, false), item(2, 2)]); assert.equal(badge(h)[1].trim(), '1'); assert.equal(label(h), '1 unread notification'); });
test('R6 99', () => assert.equal(badge(ready(Array.from({ length: 99 }, (_, i) => item(i, i, false))))[1].trim(), '99'));
test('R6 100', () => { const h = ready(Array.from({ length: 100 }, (_, i) => item(i, i, false))); assert.equal(badge(h)[1].trim(), '99+'); assert.equal(label(h), '100 unread notifications'); });
test('R6 none unread', () => { const h = ready([item(1, 1)]); assert.ok(!badge(h)); assert.ok(!/unread notification/.test(h)); });
for (const [min, want] of [[0, 'Just now'], [0.98, 'Just now'], [1, '1 min ago'], [59.9, '59 min ago'], [60, '1 hr ago'], [23 * 60 + 59, '23 hr ago'], [24 * 60, '2026-03-01']])
  test(`R7 ${min} minutes`, () => { const m = age(min); assert.equal(m[2], want); assert.equal(m[1], ago(min)); });
