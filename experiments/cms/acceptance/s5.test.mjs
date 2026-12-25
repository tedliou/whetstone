import { test, assert, get, post, patch, del, problem, ok, person, write, path, fresh, change, all, uid, adminToken, BASIC, STEP } from './lib.mjs';
const people = {}; const who = async (r) => (people[r] ??= await person(r));
const pub = async (t) => write((t ?? (await who('editor'))).token, { status: 'published' });
const say = async (p, who, o = {}) => ok(await post(`${path(p.slug)}/comments`, { body: `c ${uid()}`, ...o }, who.token), 201).json;
const seen = (p, token) => all(`${path(p.slug)}/comments`, token);
const mod = async (id, status, t) => patch(`/api/comments/${id}`, { status }, t ?? (await who('editor')).token);
test('s5 R1 write', async () => {
  const p = await pub(); const m = await person(); const r = ok(await post(`${path(p.slug)}/comments`, { body: '  Nice <b>post</b>  ' }, m.token), 201).json; assert.equal(r.body, 'Nice <b>post</b>'); assert.equal(r.status, 'pending'); assert.equal(r.parent_id, null); assert.equal(String(r.author.id), String(m.id)); assert.ok(r.created_at);
  problem(await post(`${path(p.slug)}/comments`, { body: 'x' }), 401, 'unauthorized'); for (const body of ['  ', 'x'.repeat(2001)]) problem(await post(`${path(p.slug)}/comments`, { body }, m.token), 422, 'validation_error');
  const d = await write((await who('author')).token); problem(await post(`${path(d.slug)}/comments`, { body: 'x' }, (await who('author')).token), 404, 'not_found');
});
test('s5 R1 parents', async () => {
  const p = await pub(); const q = await pub(); const a = await person('author'); const m = await person(); const c = await say(p, a); const w = await say(p, m); const o = await say(q, a);
  assert.equal((await say(p, a, { parent_id: c.id })).parent_id, c.id); for (const parent_id of [w.id, o.id, 99999999]) problem(await post(`${path(p.slug)}/comments`, { body: 'x', parent_id }, a.token), 422, 'validation_error');
});
test('s5 R2 who is approved at once', async () => {
  const p = await pub(); for (const r of ['author', 'editor', 'admin']) assert.equal((await say(p, await person(r))).status, 'approved', r);
  const m = await person(); const c = await say(p, m); assert.equal(c.status, 'pending'); assert.equal((await say(p, m)).status, 'pending'); ok(await mod(c.id, 'approved'), 200); assert.equal((await say(await pub(), m)).status, 'approved');
  ok(await mod(c.id, 'spam'), 200);
});
test('s5 R3 what is seen', async () => {
  const p = await pub(); const a = await person('author'); const m = await person(); const n = await person(); const c1 = await say(p, a); const c2 = await say(p, m); const c3 = await say(p, a); const ids = (l) => l.map((c) => c.id);
  assert.deepEqual(ids(await seen(p)), [c1.id, c3.id]); assert.deepEqual(ids(await seen(p, m.token)), [c1.id, c2.id, c3.id]); assert.deepEqual(ids(await seen(p, n.token)), [c1.id, c3.id]); const r = (await get(`${path(p.slug)}/comments?per_page=1&page=2`)).json; assert.equal(r.total, 2); assert.equal(r.items[0].id, c3.id);
});
test('s5 R4 moderate', async () => {
  const a = await person('author'); const b = await person('author'); const e = await who('editor'); const p = await pub(a); const q = await pub(b); const m = await person(); const c = await say(p, m); const d = await say(q, m);
  const l = async (t) => (await all('/api/comments?status=pending', t)); const le = await l(e.token); assert.ok(le.some((x) => x.id === c.id && x.post.slug === p.slug && x.post.title === p.title) && le.some((x) => x.id === d.id)); assert.deepEqual((await l(a.token)).map((x) => x.id), [c.id]);
  problem(await get('/api/comments?status=pending', { token: m.token }), 403, 'forbidden'); problem(await get('/api/comments?status=pending'), 401, 'unauthorized'); problem(await mod(d.id, 'approved', a.token), 403, 'forbidden'); problem(await mod(c.id, 'approved', m.token), 403, 'forbidden'); problem(await mod(c.id, 'deleted', e.token), 422, 'validation_error');
  assert.equal(ok(await mod(c.id, 'approved', a.token), 200).json.status, 'approved'); assert.equal((await seen(p)).length, 1); ok(await mod(c.id, 'pending'), 200); assert.equal((await seen(p)).length, 0);
});
test('s5 R5 delete with replies', async () => {
  const p = await pub(); const w = await person('author'); const a = await say(p, w); const b = await say(p, w, { parent_id: a.id }); const c = await say(p, w, { parent_id: b.id }); const x = (i, t = w.token) => del(`/api/comments/${i}`, t);
  problem(await x(a.id, (await person()).token), 403, 'forbidden'); ok(await x(a.id), 204); let l = await seen(p); const g = l.find((k) => k.id === a.id); assert.deepEqual([g.body, g.author, g.status], [null, null, 'deleted']); assert.equal(l.length, 3); assert.equal((await fresh(p.slug)).comment_count, 2);
  ok(await x(b.id), 204); assert.equal((await seen(p)).length, 3); ok(await x(c.id, (await who('editor')).token), 204); assert.deepEqual(await seen(p), []); assert.equal((await fresh(p.slug)).comment_count, 0);
});
test('s5 R6 spam hides what is below', async () => {
  const p = await pub(); const w = await person('author'); const v = await person('author'); const a = await say(p, w); const b = await say(p, v, { parent_id: a.id }); const c = await say(p, v, { parent_id: b.id }); const o = await say(p, v);
  ok(await mod(a.id, 'spam'), 200); assert.deepEqual((await seen(p)).map((k) => k.id), [o.id]); assert.equal((await fresh(p.slug)).comment_count, 1); assert.equal((await get(`${path(p.slug)}/comments?per_page=1`)).json.total, 1); ok(await mod(a.id, 'approved'), 200); assert.deepEqual((await seen(p)).map((k) => k.id), [a.id, b.id, c.id, o.id]); assert.equal((await fresh(p.slug)).comment_count, 4);
});
test('s5 R7 count in lists', async () => { const p = await pub(); await say(p, await person('author')); await say(p, await person()); assert.equal((await fresh(p.slug)).comment_count, 1); assert.equal((await all('/api/posts')).find((x) => x.slug === p.slug).comment_count, 1); });
test('s5 R8 at most 5 in 60 seconds, also at once', async () => {
  const p = await pub(); const m = await person(); const rs = await Promise.all(Array.from({ length: 9 }, () => post(`${path(p.slug)}/comments`, { body: 'x' }, m.token))); assert.equal(rs.filter((r) => r.status === 201).length, 5, rs.map((r) => r.status).join()); const r = problem(await post(`${path(p.slug)}/comments`, { body: 'x' }, m.token), 429, 'too_many_comments'); const w = Number(r.headers.get('retry-after')); assert.ok(w >= 1 && w <= 60, `${w}`); await say(p, await person());
  const mine = await all(`${path(p.slug)}/comments`, m.token); ok(await del(`/api/comments/${mine[0].id}`, m.token), 204); problem(await post(`${path(p.slug)}/comments`, { body: 'x' }, m.token), 429, 'too_many_comments');
});
test('s5 R5 replies keep their place', async () => {
  const p = await pub(); const w = await person('author'); const a = await say(p, w); const b = await say(p, w, { parent_id: a.id }); const m = await person(); const c = await say(p, m, { parent_id: b.id }); assert.equal(c.status, 'pending'); const x = (i, t = w.token) => del(`/api/comments/${i}`, t); // The reply that keeps them is only pending.
  ok(await x(b.id), 204); ok(await x(a.id), 204); assert.deepEqual((await seen(p)).map((k) => [k.id, k.status]), [[a.id, 'deleted'], [b.id, 'deleted']]); assert.equal((await fresh(p.slug)).comment_count, 0); ok(await x(c.id, m.token), 204); assert.deepEqual(await seen(p, m.token), []);
});
