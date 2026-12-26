import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const m = await import(pathToFileURL(join(process.env.REPO, 'src/index.js')));

const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
function lab(options = {}) {
  const s = { time: 0, calls: [], cache: null };
  s.cache = m.createCache({ ttl: 100, now: () => s.time, load: (key) => new Promise((ok, no) => s.calls.push({ key, ok, no })), ...options });
  return s;
}
const value = (p) => Promise.race([p, flush().then(() => 'PENDING')]);
test('R1 shared', async () => { const s = lab(); const ps = Array.from({ length: 10 }, () => s.cache.get('a')); await flush(); assert.equal(s.calls.length, 1); s.calls[0].ok(7); assert.deepEqual(await Promise.all(ps), Array(10).fill(7)); });
test('R1 keys apart', async () => { const s = lab(); s.cache.get('a'); s.cache.get('b'); await flush(); assert.equal(s.calls.length, 2); });
test('R2 failure', async () => { const s = lab(); const ps = [s.cache.get('a'), s.cache.get('a')]; await flush(); s.calls[0].no(new Error('x')); const r = await Promise.allSettled(ps); assert.ok(r.every((x) => x.status === 'rejected')); const p = s.cache.get('a'); await flush(); assert.equal(s.calls.length, 2); s.calls[1].ok(1); assert.equal(await p, 1); });
test('R2 load throws at once', async () => { let n = 0; const c = m.createCache({ ttl: 100, now: () => 0, load: () => { n++; throw new Error('x'); } }); await assert.rejects(async () => c.get('a')); await assert.rejects(async () => c.get('a')); assert.equal(n, 2); });
test('R3 set wins', async () => { const s = lab(); const p = s.cache.get('a'); await flush(); s.cache.set('a', 1); assert.equal(await value(s.cache.get('a')), 1); s.calls[0].ok(2); assert.equal(await p, 2); await flush(); assert.equal(await value(s.cache.get('a')), 1); });
for (const how of ['delete', 'clear']) test(`R3 ${how} wins`, async () => { const s = lab(); const p = s.cache.get('a'); await flush(); s.cache[how]('a'); const q = s.cache.get('a'); await flush(); assert.equal(s.calls.length, 2); s.calls[0].ok('old'); assert.equal(await p, 'old'); await flush(); assert.equal(s.cache.size, 0); const r = s.cache.get('a'); await flush(); assert.equal(s.calls.length, 2, 'joins the second load'); s.calls[1].ok('new'); assert.equal(await q, 'new'); assert.equal(await r, 'new'); assert.equal(await value(s.cache.get('a')), 'new'); });
test('R3 old load ends last', async () => { const s = lab(); const p = s.cache.get('a'); await flush(); s.cache.delete('a'); const q = s.cache.get('a'); await flush(); s.calls[1].ok('new'); assert.equal(await q, 'new'); s.calls[0].ok('old'); await p; await flush(); assert.equal(await value(s.cache.get('a')), 'new'); });
test('R3 failed old load leaves the new one alone', async () => { const s = lab(); const p = s.cache.get('a'); await flush(); s.cache.delete('a'); const q = s.cache.get('a'); await flush(); s.calls[0].no(new Error('x')); await assert.rejects(p); const r = s.cache.get('a'); await flush(); assert.equal(s.calls.length, 2); s.calls[1].ok(3); assert.deepEqual(await Promise.all([q, r]), [3, 3]); });
async function filled(options, ...given) { const v = given.length ? given[0] : 'v1'; const s = lab(options); const p = s.cache.get('a'); await flush(); s.calls[0].ok(v); await p; await flush(); return s; }
test('R4 stale at once', async () => { const s = await filled({ stale: 50 }); s.time = 120; assert.equal(await value(s.cache.get('a')), 'v1'); assert.equal(await value(s.cache.get('a')), 'v1'); await flush(); assert.equal(s.calls.length, 2); s.calls[1].ok('v2'); await flush(); assert.equal(await value(s.cache.get('a')), 'v2'); });
test('R4 edges', async () => { let s = await filled({ stale: 50 }); s.time = 100; assert.equal(await value(s.cache.get('a')), 'v1'); await flush(); assert.equal(s.calls.length, 2); s = await filled({ stale: 50 }); s.time = 150; assert.equal(await value(s.cache.get('a')), 'PENDING'); });
test('R4 off by default', async () => { const s = await filled({}); s.time = 100; assert.equal(await value(s.cache.get('a')), 'PENDING'); });
test('R4 failed refresh', async () => { const bad = []; const h = (e) => bad.push(e); process.on('unhandledRejection', h); const s = await filled({ stale: 50 }); s.time = 120; await s.cache.get('a'); await flush(); s.calls[1].no(new Error('x')); await flush(); assert.equal(await value(s.cache.get('a')), 'v1'); await flush(); assert.equal(s.calls.length, 3); await new Promise((r) => setTimeout(r, 5)); process.off('unhandledRejection', h); assert.equal(bad.length, 0); });
test('R4 refresh still running when it is too old', async () => { const s = await filled({ stale: 50 }); s.time = 120; await s.cache.get('a'); await flush(); s.time = 200; const p = s.cache.get('a'); await flush(); assert.equal(s.calls.length, 2); s.calls[1].ok('v2'); assert.equal(await p, 'v2'); });
test('R4 set beats a refresh', async () => { const s = await filled({ stale: 50 }); s.time = 120; await s.cache.get('a'); await flush(); s.cache.set('a', 'mine'); s.calls[1].ok('v2'); await flush(); assert.equal(await value(s.cache.get('a')), 'mine'); });
test('R5 get counts as use', async () => { const s = lab({ max: 2 }); s.cache.set('a', 1); s.cache.set('b', 2); await s.cache.get('a'); s.cache.set('c', 3); assert.equal(s.cache.size, 2); assert.equal(await value(s.cache.get('a')), 1); assert.equal(await value(s.cache.get('b')), 'PENDING'); });
test('R5 set of an old key', async () => { const s = lab({ max: 2 }); s.cache.set('a', 1); s.cache.set('b', 2); s.cache.set('a', 9); assert.equal(s.cache.size, 2); s.cache.set('c', 3); assert.equal(await value(s.cache.get('a')), 9); assert.equal(await value(s.cache.get('b')), 'PENDING'); });
test('R5 loads count', async () => { const s = lab({ max: 1 }); s.cache.set('a', 1); const p = s.cache.get('b'); await flush(); assert.equal(s.cache.size, 1); s.calls[0].ok(2); await p; await flush(); assert.equal(s.cache.size, 1); assert.equal(await value(s.cache.get('b')), 2); });
test('R5 stale read counts as use', async () => { const s = lab({ max: 2, stale: 1000 }); s.cache.set('a', 1); s.cache.set('b', 2); s.time = 150; await s.cache.get('a'); s.cache.set('c', 3); assert.equal(await value(s.cache.get('a')), 1); });
test('R6 undefined', async () => { const s = await filled({}, undefined); assert.equal(await value(s.cache.get('a')), undefined); await flush(); assert.equal(s.calls.length, 1); assert.equal(s.cache.size, 1); });
test('R7 age from the end', async () => { const s = lab(); const p = s.cache.get('a'); await flush(); s.time = 80; s.calls[0].ok(1); await p; s.time = 170; assert.equal(await value(s.cache.get('a')), 1); });
