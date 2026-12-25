import { test, assert, get, post, patch, del, problem, ok, person, write, path, fresh, change, all, uid, adminToken, BASIC, STEP } from './lib.mjs';
const people = {}; const who = async (r) => (people[r] ??= await person(r));
const cat = async (o = {}) => ok(await post('/api/categories', { name: `C ${uid()}`, ...o }, (await who('editor')).token), 201).json;
const cats = async () => ok(await get('/api/categories'), 200).json;
const slugs = async (q) => (await all(`/api/posts?${q}`)).map((p) => p.slug);
test('s4 R1 create categories', async () => {
  const u = uid(); const c = await cat({ name: `Big News ${u}` }); assert.equal(c.slug, `big-news-${u}`); assert.equal(c.parent_id, null); assert.equal(c.post_count, 0); assert.equal(c.name, `Big News ${u}`);
  const k = await cat({ parent_id: c.id }); assert.equal(k.parent_id, c.id); const l = await cats(); assert.ok(Array.isArray(l)); assert.ok(l.some((x) => x.id === k.id)); assert.equal((await cat({ name: `Big News ${u}` })).slug, `big-news-${u}-2`);
  const e = await who('editor'); problem(await post('/api/categories', { name: 'x', slug: c.slug }, e.token), 409, 'slug_taken'); problem(await post('/api/categories', { name: 'x', parent_id: 99999999 }, e.token), 422, 'validation_error'); problem(await post('/api/categories', { name: 'x' }, (await who('author')).token), 403, 'forbidden'); problem(await post('/api/categories', { name: 'x' }), 401, 'unauthorized');
});
test('s4 R2 the tree has no cycles', async () => {
  const e = await who('editor'); const a = await cat(); const b = await cat({ parent_id: a.id }); const c = await cat({ parent_id: b.id });
  for (const p of [a.id, b.id, c.id]) problem(await patch(`/api/categories/${a.id}`, { parent_id: p }, e.token), 409, 'category_cycle');
  assert.equal(ok(await patch(`/api/categories/${c.id}`, { parent_id: null }, e.token), 200).json.parent_id, null); assert.equal(ok(await patch(`/api/categories/${c.id}`, { name: 'Zed' }, e.token), 200).json.parent_id, null); problem(await patch(`/api/categories/${c.id}`, { parent_id: 99999999 }, e.token), 422); problem(await patch('/api/categories/99999999', { name: 'x' }, e.token), 404, 'not_found');
});
test('s4 R2 no cycle from two moves at the same moment', async () => {
  const e = await who('editor');
  for (let i = 0; i < 6; i++) { const a = await cat(); const b = await cat(); await Promise.all([patch(`/api/categories/${a.id}`, { parent_id: b.id }, e.token), patch(`/api/categories/${b.id}`, { parent_id: a.id }, e.token)]); const l = Object.fromEntries((await cats()).map((c) => [c.id, c])); assert.ok(!(l[a.id].parent_id === b.id && l[b.id].parent_id === a.id), 'cycle'); }
});
test('s4 R3 delete a category', async () => {
  const e = await who('editor'); const a = await cat(); const b = await cat({ parent_id: a.id }); const c = await cat({ parent_id: b.id }); const p = await write(e.token, { status: 'published', category_ids: [a.id, b.id] });
  ok(await del(`/api/categories/${b.id}`, e.token), 204); const l = await cats(); assert.equal(l.find((x) => x.id === c.id).parent_id, a.id); assert.ok(!l.some((x) => x.id === b.id)); assert.deepEqual((await fresh(p.slug)).categories.map((x) => x.id), [a.id]); problem(await del(`/api/categories/${b.id}`, e.token), 404, 'not_found');
});
test('s4 R4 categories and tags of a post', async () => {
  const e = await who('editor'); const z = await cat({ name: `Zed ${uid()}` }); const a = await cat({ name: `Abe ${uid()}` }); const p = await write(e.token, { category_ids: [z.id, a.id], tags: [' Vue ', 'vue', 'API'] });
  assert.deepEqual(p.categories, [{ id: a.id, name: a.name, slug: a.slug }, { id: z.id, name: z.name, slug: z.slug }]); assert.deepEqual(p.tags, ['api', 'vue']);
  const q = ok(await patch(path(p.slug), { title: 'n' }, e.token, p.etag), 200).json; assert.deepEqual(q.tags, ['api', 'vue']); assert.equal(q.categories.length, 2);
  const r = ok(await change(p.slug, { tags: [], category_ids: [] }, e.token), 200); assert.deepEqual([r.json.tags, r.json.categories], [[], []]);
  for (const b of [{ category_ids: [99999999] }, { tags: [' '] }, { tags: ['x'.repeat(41)] }, { tags: ['a,b'] }, { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }]) problem(await post('/api/posts', { title: 'x', ...b }, e.token), 422, 'validation_error');
  const w = await write(e.token); const t = await patch(path(w.slug), { tags: ['new'] }, e.token, w.etag); assert.notEqual(t.etag, w.etag, 'a change of tags changes the ETag');
});
test('s4 R5 filters', async () => {
  const e = await who('editor'); const a = await cat(); const b = await cat({ parent_id: a.id }); const c = await cat({ parent_id: b.id }); const tag = `t${uid()}`; const word = `w${uid()}`;
  const p1 = await write(e.token, { status: 'published', category_ids: [c.id, a.id], tags: [tag] }); const p2 = await write(e.token, { status: 'published', category_ids: [b.id], body: word }); const d = await write(e.token, { category_ids: [a.id], tags: [tag] });
  assert.deepEqual((await slugs(`category=${a.slug}`)).sort(), [p1.slug, p2.slug].sort()); assert.deepEqual(await slugs(`category=${c.slug}`), [p1.slug]); assert.deepEqual(await slugs(`tag=${tag}`), [p1.slug]); assert.deepEqual(await slugs(`category=${a.slug}&q=${word}`), [p2.slug]); assert.deepEqual(await slugs(`category=${a.slug}&tag=${tag}&q=${word}`), []);
  assert.deepEqual(await slugs('category=no-such'), []); assert.deepEqual(await slugs('tag=no-such-tag'), []); const r = (await get(`/api/posts?category=${a.slug}&per_page=1`)).json; assert.equal(r.total, 2); assert.equal(r.items.length, 1);
  assert.deepEqual((await all(`/api/posts?status=draft&tag=${tag}`, e.token)).map((p) => p.slug), [d.slug]);
});
test('s4 R6 search', async () => {
  const e = await who('editor'); const u = uid().replace(/\d/g, 'g'); const mk = (title, body) => write(e.token, { status: 'published', title: `${title} ${u}`, body });
  const a = await mk('Apple Pie', 'sweet dessert'); const b = await mk('Growth', 'up 100% this_year'); const c = await mk('Days', 'after 100 days thisXyear'); const d = await mk('Path', 'C:\\temp folder'); const z = await mk('中文標題', '搜尋測試內容');
  const q = async (s) => (await slugs(`q=${encodeURIComponent(`${s} ${u}`)}`)).sort(); assert.deepEqual(await q('DESSERT pple'), [a.slug]); assert.deepEqual(await q('apple nothing'), []); assert.deepEqual(await q('100%'), [b.slug]); assert.deepEqual(await q('this_year'), [b.slug]); assert.deepEqual(await q('100'), [b.slug, c.slug].sort()); assert.deepEqual(await q('c:\\temp'), [d.slug]); assert.deepEqual(await q('搜尋測試'), [z.slug]); assert.deepEqual(await q("' OR 1=1 --"), []);
});
test('s4 R7 R8 counts', async () => {
  const e = await who('editor'); const a = await cat(); const b = await cat({ parent_id: a.id }); const t = `t${uid()}`; await write(e.token, { status: 'published', category_ids: [b.id], tags: [t] }); const p = await write(e.token, { status: 'published', category_ids: [a.id, b.id], tags: [t] }); await write(e.token, { category_ids: [a.id], tags: [t, `only-draft-${t}`] });
  const n = async () => { const l = await cats(); const list = (await get('/api/tags')).json; assert.ok(Array.isArray(list)); return [l.find((x) => x.id === a.id).post_count, l.find((x) => x.id === b.id).post_count, list.find((x) => x.name === t)?.post_count, list.some((x) => x.name === `only-draft-${t}`)]; };
  assert.deepEqual(await n(), [1, 2, 2, false]); ok(await change(p.slug, { status: 'draft' }, e.token), 200); assert.deepEqual(await n(), [0, 1, 1, false]);
});
