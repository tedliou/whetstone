import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const load = (p) => import(pathToFileURL(join(process.env.REPO, p)));

import { mock } from 'node:test';
const { getJson, HttpError } = await load('src/index.js');
const res = (status, headers = {}, body = '{"ok":1}') => new Response(status === 204 ? null : body, { status, headers });
/** Runs getJson on a fake clock; returns { waits, calls, value | error }. */
async function play(script, opts = {}, onTick) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  try {
    let now = 0; const at = []; let i = 0; let done;
    const fetch = async (url, init) => { at.push(now); fetch.init = init; const s = script[Math.min(i++, script.length - 1)]; if (s instanceof Error) throw s; return s(); };
    getJson('https://api.test/x', { fetch, ...opts }).then((value) => (done = { value }), (error) => (done = { error }));
    const flush = async () => { for (let k = 0; k < 40; k++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
    await flush();
    while (!done && now < 200_000) { now += 500; mock.timers.tick(500); onTick?.(now); await flush(); }
    return { ...done, calls: at.length, waits: at.slice(1).map((t, k) => t - at[k]), now, init: fetch.init };
  } finally { mock.timers.reset(); }
}
const s = (status, h) => () => res(status, h);
test('R1 503 then 200', async () => { const r = await play([s(503), s(200)]); assert.deepEqual(r.value, { ok: 1 }); assert.equal(r.calls, 2); });
test('R1 fetch rejects then 200', async () => { const r = await play([new TypeError('net'), s(200)]); assert.deepEqual(r.value, { ok: 1 }); });
test('R1 429 then 200', async () => assert.equal((await play([s(429), s(200)])).calls, 2));
for (const c of [400, 404, 408]) test(`R1 ${c} once`, async () => { const r = await play([s(c)]); assert.equal(r.calls, 1); assert.equal(r.error.status, c); });
test('R2 always 500', async () => { const r = await play([s(500)]); assert.equal(r.calls, 4); assert.ok(r.error instanceof HttpError); assert.equal(r.error.status, 500); });
test('R2 always rejects', async () => { const e = new TypeError('net'); const r = await play([e]); assert.equal(r.calls, 4); assert.equal(r.error, e); });
test('R3 waits', async () => assert.deepEqual((await play([s(500)])).waits, [1000, 2000, 4000]));
test('R4 Retry-After 7', async () => assert.deepEqual((await play([s(429, { 'Retry-After': '7' }), s(200)])).waits, [7000]));
test('R4 capped', async () => assert.deepEqual((await play([s(503, { 'Retry-After': '120' }), s(200)])).waits, [30000]));
test('R4 other form ignored', async () => { for (const v of ['Wed, 21 Oct 2026 07:28:00 GMT', '1.5', '-3', 'soon', '']) assert.deepEqual((await play([s(503, { 'Retry-After': v }), s(200)])).waits, [1000], v); });
test('R4 zero', async () => { const r = await play([s(429, { 'Retry-After': '0' }), s(200)]); assert.ok(r.waits[0] <= 500, String(r.waits)); });
test('R4 not on 500', async () => assert.deepEqual((await play([s(500, { 'Retry-After': '7' }), s(200)])).waits, [1000]));
test('R5 signal passed', async () => { const c = new AbortController(); const r = await play([s(200)], { signal: c.signal }); assert.equal(r.init.signal, c.signal); });
test('R5 abort during a wait', async () => { const c = new AbortController(); const why = new Error('stop'); const r = await play([s(500)], { signal: c.signal }, (now) => now === 1500 && c.abort(why)); assert.equal(r.error, why); assert.equal(r.calls, 2); assert.equal(r.now, 1500); });
test('R5 fetch rejects because of the abort', async () => { const c = new AbortController(); const why = new Error('stop'); let n = 0; const fetch = async () => { n++; c.abort(why); throw why; }; await assert.rejects(getJson('https://api.test/x', { fetch, signal: c.signal }), (e) => e === why); assert.equal(n, 1); });
