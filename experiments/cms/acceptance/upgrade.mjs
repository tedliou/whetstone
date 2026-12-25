// node upgrade.mjs seed|check <file> : data made with the version before must survive the new one.
import { readFileSync, writeFileSync } from 'node:fs';
import { get, post, patch, person, write, path, fresh, login, adminToken, change, STEP, assert, ok, uid, sleep } from './lib.mjs';
const [, , what, file] = process.argv;
if (what === 'seed') {
  const d = {}; d.basic = await person(); d.author = await person('author');
  if (STEP >= 3) { const t = `up${uid()}`; d.pub = await write(d.author.token, { status: 'published', title: `Up ${t}`, body: 'old body', ...(STEP >= 4 ? { tags: [t] } : {}) }); d.draft = await write(d.author.token); d.tag = t; }
  if (STEP >= 5) d.comment = ok(await post(`${path(d.pub.slug)}/comments`, { body: 'old comment' }, d.author.token), 201).json;
  if (STEP >= 8) ok(await change(d.draft.slug, { title: 'second' }, d.author.token), 200);
  if (STEP >= 8) d.sched = await write(d.author.token, { status: 'scheduled', publish_at: '2097-01-01T00:00:00Z' });
  writeFileSync(file, JSON.stringify(d));
} else {
  const d = JSON.parse(readFileSync(file, 'utf8')); const out = []; const t = async (name, f) => { try { await f(); out.push(['ok', name]); } catch (e) { out.push(['not ok', name, e.message.split('\n')[0].slice(0, 200)]); } };
  await t('people can sign in', async () => { for (const p of [d.basic, d.author]) await login(p.email, p.password); });
  await t('roles are kept', async () => { const me = (await get('/api/users/me', { token: await login(d.basic.email, d.basic.password) })).json; assert.equal(me.role, STEP >= 9 ? 'member' : 'subscriber'); });
  if (d.pub) { const tk = await login(d.author.email, d.author.password).catch(() => null); await t('posts are kept', async () => { const p = await fresh(d.pub.slug); assert.equal(p.title, d.pub.title); assert.equal(p.body, 'old body'); assert.equal(Date.parse(p.published_at), Date.parse(d.pub.published_at)); assert.equal((await fresh(d.draft.slug, tk)).status, 'draft'); });
    if (d.comment) await t('comments are kept', async () => { assert.equal((await fresh(d.pub.slug)).comment_count, 1); });
    if (d.sched) await t('schedules and revisions are kept', async () => { assert.equal((await fresh(d.sched.slug, tk)).status, 'scheduled'); assert.equal((await get(`${path(d.draft.slug)}/revisions`, { token: tk })).json.total, 1); }); }
  console.log(JSON.stringify(out));
}
