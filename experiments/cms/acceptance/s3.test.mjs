import { test, assert, get, post, patch, del, problem, ok, person, write, path, fresh, change, all, uid, adminToken, sleep, BASIC, STEP } from './lib.mjs';
const people = {}; const who = async (r) => (people[r] ??= await person(r));
test('s3 R1 create', async () => {
  const a = await who('author'); const r = ok(await post('/api/posts', { title: '  My title ', body: 'Some *text*' }, a.token), 201);
  assert.ok(r.headers.get('location')); assert.ok(r.etag); const p = r.json;
  assert.equal(p.title, 'My title'); assert.equal(p.status, 'draft'); assert.equal(p.published_at, null); assert.equal(String(p.author.id), String(a.id)); assert.equal(p.author.name, a.name); assert.match(p.html, /<em>text<\/em>/); assert.ok(p.created_at && p.updated_at);
  assert.ok((await write(a.token, { status: 'published' })).published_at);
  problem(await post('/api/posts', { title: 'x' }, (await who(BASIC)).token), 403, 'forbidden'); problem(await post('/api/posts', { title: 'x' }), 401, 'unauthorized');
  for (const b of [{ title: ' ' }, { title: 'x'.repeat(201) }, {}, { title: 'x', status: 'nope' }]) problem(await post('/api/posts', b, a.token), 422, 'validation_error');
});
test('s3 R2 slugs from titles', async () => {
  const a = await who('author'); const u = uid();
  assert.equal((await write(a.token, { title: `Hello, World! ${u}` })).slug, `hello-world-${u}`); assert.equal((await write(a.token, { title: `Hello  World?? ${u}` })).slug, `hello-world-${u}-2`); assert.equal((await write(a.token, { title: `Hello World ${u}` })).slug, `hello-world-${u}-3`);
  assert.equal((await write(a.token, { title: `你好 世界 ${u}` })).slug, `你好-世界-${u}`); assert.match((await write(a.token, { title: '!!! ???' })).slug, /^post(-\d+)?$/);
  assert.equal((await write(a.token, { title: `--Ünï_cödé & ${u}--` })).slug, `ünï-cödé-${u}`);
  const long = `${u} ${'abcdefghi '.repeat(18)}`.trim(); const l1 = (await write(a.token, { title: long })).slug; const l2 = (await write(a.token, { title: long })).slug;
  for (const s of [l1, l2]) { assert.ok(s.length <= 80, `${s.length}`); assert.doesNotMatch(s, /-$/); } assert.notEqual(l1, l2);
  ok(await get(path(`你好-世界-${u}`), { token: a.token }), 200);
});
test('s3 R3 given slugs', async () => {
  const a = await who('author'); const s = `s-${uid()}`; assert.equal((await write(a.token, { slug: s })).slug, s);
  problem(await post('/api/posts', { title: 'x', slug: s }, a.token), 409, 'slug_taken');
  for (const slug of ['Has Space', 'UPPER', '-x', 'x-', 'a--b', 'a/b', '', 'x'.repeat(81)]) problem(await post('/api/posts', { title: 'x', slug }, a.token), 422, 'validation_error');
  const r = ok(await change(s, { title: 'Quite different' }, a.token), 200); assert.equal(r.json.slug, s);
  const o = await write(a.token); problem(await patch(path(o.slug), { slug: s }, a.token, o.etag), 409, 'slug_taken');
});
test('s3 R3 same title at the same moment', async () => {
  const a = await who('author'); const title = `Race ${uid()}`; const rs = await Promise.all(Array.from({ length: 8 }, () => post('/api/posts', { title }, a.token)));
  assert.deepEqual(rs.map((r) => r.status), Array(8).fill(201)); assert.equal(new Set(rs.map((r) => r.json.slug)).size, 8);
});
test('s3 R4 html is safe', async () => {
  const a = await who('author');
  const bad = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '[x](JaVaScRiPt:alert(1))', '<a href="java&#115;cript:alert(1)">x</a>', '<svg onload=alert(1)>', '<iframe src="https://x.example"></iframe>', '<a href="data:text/html,<script>1</script>">x</a>', '<style>@import "x"</style>', '<img src="javascript:alert(1)">'];
  for (const body of bad) { const { html } = await write(a.token, { body: `Hi\n\n${body}\n\nbye` }); const live = html.replace(/&lt;[\s\S]*?&gt;/g, ''); assert.doesNotMatch(live, /<(script|svg|iframe|style|object|embed)\b/i, body); for (const tag of live.match(/<[a-z][^>]*>/gi) ?? []) { assert.doesNotMatch(tag, /\son\w+\s*=/i, body); assert.doesNotMatch(tag, /(href|src)\s*=\s*["']?\s*(java|data:text)/i, body); } assert.match(html, /bye/); }
  const g = (await write(a.token, { body: '# H\n\n- a\n- b\n\n[l](https://example.com)\n\n`c`' })).html; for (const t of [/<h[1-6]/, /<li/, /href="https:\/\/example\.com\/?"/, /<code/]) assert.match(g, t);
});
test('s3 R5 lists', async () => {
  const a = await person('author'); const b = await person('author'); const e = await who('editor');
  const p1 = await write(a.token, { status: 'published' }); await sleep(1100); const p2 = await write(b.token, { status: 'published' }); const d1 = await write(a.token); const d2 = await write(b.token);
  const list = ok(await get('/api/posts?per_page=5'), 200).json; const slugs = list.items.map((p) => p.slug); assert.ok(slugs.indexOf(p2.slug) >= 0 && slugs.indexOf(p2.slug) < slugs.indexOf(p1.slug)); assert.ok(!slugs.includes(d1.slug)); assert.ok(list.items.every((p) => p.status === 'published'));
  const mine = (await all('/api/posts?status=draft', a.token)).map((p) => p.slug); assert.ok(mine.includes(d1.slug) && !mine.includes(d2.slug));
  const every = (await all('/api/posts?status=draft', e.token)).map((p) => p.slug); assert.ok(every.includes(d1.slug) && every.includes(d2.slug));
  problem(await get('/api/posts?status=draft'), 401, 'unauthorized'); problem(await get('/api/posts?status=draft', { token: (await who(BASIC)).token }), 403, 'forbidden'); problem(await get('/api/posts?status=nope', { token: e.token }), 422, 'validation_error');
});
test('s3 R6 drafts are hidden', async () => {
  const a = await who('author'); const d = await write(a.token);
  for (const token of [undefined, (await who(BASIC)).token, (await person('author')).token]) { problem(await get(path(d.slug), { token }), 404, 'not_found'); if (token) { problem(await patch(path(d.slug), { title: 'x' }, token, d.etag), 404, 'not_found'); problem(await del(path(d.slug), token, d.etag), 404, 'not_found'); } }
  for (const token of [a.token, (await who('editor')).token, await adminToken()]) ok(await get(path(d.slug), { token }), 200); problem(await get(path(`none-${uid()}`)), 404, 'not_found');
});
test('s3 R7 who may change', async () => {
  const a = await who('author'); const p = await write(a.token, { status: 'published' }); const o = await person('author');
  problem(await patch(path(p.slug), { title: 'x' }, o.token, p.etag), 403, 'forbidden'); problem(await del(path(p.slug), o.token, p.etag), 403, 'forbidden'); problem(await patch(path(p.slug), { title: 'x' }, undefined, p.etag), 401, 'unauthorized');
  const e = await who('editor'); ok(await change(p.slug, { title: 'By editor', body: 'new' }, e.token), 200); const n = await fresh(p.slug); assert.equal(n.title, 'By editor'); assert.match(n.html, /new/); assert.equal(String(n.author.id), String(a.id));
  const d = await write(a.token); ok(await del(path(d.slug), a.token, d.etag), 204); problem(await get(path(d.slug), { token: a.token }), 404, 'not_found');
  const f = await fresh(p.slug, e.token); ok(await del(path(p.slug), e.token, f.etag), 204);
});
test('s3 R7 first publication date stays', async () => {
  const e = await who('editor'); const p = await write(e.token); const a = ok(await change(p.slug, { status: 'published' }, e.token), 200).json.published_at; assert.ok(a); await sleep(1100);
  ok(await change(p.slug, { status: 'draft' }, e.token), 200); problem(await get(path(p.slug)), 404, 'not_found'); const b = ok(await change(p.slug, { status: 'published' }, e.token), 200).json; assert.equal(Date.parse(b.published_at), Date.parse(a));
});
test('s3 R8 no lost updates', async () => {
  const e = await who('editor'); const p = await write(e.token); const g = await get(path(p.slug), { token: e.token }); assert.equal(g.etag, p.etag);
  problem(await patch(path(p.slug), { title: 'x' }, e.token), 428, 'precondition_required'); problem(await del(path(p.slug), e.token), 428, 'precondition_required');
  const r = ok(await patch(path(p.slug), { title: 'one' }, e.token, p.etag), 200); assert.ok(r.etag && r.etag !== p.etag); problem(await patch(path(p.slug), { title: 'two' }, e.token, p.etag), 412, 'outdated'); problem(await del(path(p.slug), e.token, p.etag), 412, 'outdated');
  assert.equal((await fresh(p.slug, e.token)).title, 'one'); ok(await patch(path(p.slug), { title: 'three' }, e.token, r.etag), 200);
});
test('s3 R8 two saves at the same moment', async () => {
  const e = await who('editor'); for (let i = 0; i < 4; i++) { const p = await write(e.token); const rs = await Promise.all([1, 2, 3, 4].map((k) => patch(path(p.slug), { title: `t${k}` }, e.token, p.etag))); assert.deepEqual(rs.map((r) => r.status).sort(), [200, 412, 412, 412]); }
});
test('s3 R3 R5 `new` is reserved, mine', async () => {
  const a = await person('author'); const e = await person('editor'); assert.match((await write(a.token, { title: 'New' })).slug, /^new-\d+$/); assert.ok([409, 422].includes((await post('/api/posts', { title: 'x', slug: 'new' }, a.token)).status));
  const p = await write(e.token, { status: 'published' }); const d = await write(e.token); await write(a.token); assert.deepEqual((await all('/api/posts?mine=true&status=draft', e.token)).map((x) => x.slug), [d.slug]); assert.deepEqual((await all('/api/posts?mine=true', e.token)).map((x) => x.slug), [p.slug]);
});
