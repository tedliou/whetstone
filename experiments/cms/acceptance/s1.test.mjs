import { test, assert, get, api, problem, ok, compose, until, healthy } from './lib.mjs';
test('s1 R1 pages are served, also when opened directly', async () => {
  for (const p of ['/', '/some/page']) { const r = ok(await get(p), 200); assert.match(r.headers.get('content-type'), /text\/html/); assert.match(r.text, /<div id="app"|<script/); }
});
test('s1 R2 health is ok', async () => { const r = ok(await get('/api/health'), 200); assert.deepEqual(r.json, { status: 'ok' }); });
test('s1 R3 openapi description', async () => { const r = ok(await get('/api/openapi.json'), 200); assert.ok(r.json.openapi); assert.ok(Object.keys(r.json.paths).some((p) => p.endsWith('/health'))); });
test('s1 R7 unknown api path is a problem', async () => { problem(await get('/api/nope/nope'), 404, 'not_found'); });
test('s1 R7 wrong method is a problem', async () => { problem(await api('DELETE', '/api/health'), 405); });
test('s1 R2 health is 503 without the database and recovers', async () => {
  compose('stop', 'db');
  try { const t = Date.now(); const r = await get('/api/health'); assert.equal(r.status, 503); assert.ok(Date.now() - t < 6500, `took ${Date.now() - t} ms`); }
  finally { compose('start', 'db'); }
  await healthy();
});
