import { test, assert, get, api, post, patch, del, problem, ok, person, write, path, fresh, change, all, uid, compose, healthy, BASIC, STEP } from './lib.mjs';
import { readFileSync } from 'node:fs';
const fix = (n) => readFileSync(new URL(`./fix/${n}`, import.meta.url)); const people = {}; const who = async (r) => (people[r] ??= await person(r));
const up = (file, token, { name = file, type = 'image/png', alt } = {}) => { const f = new FormData(); f.append('file', new Blob([fix(file)], { type }), name); if (alt !== undefined) f.append('alt', alt); return api('POST', '/api/media', { form: f, token }); };
const size = (b) => b[0] === 0x89 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : b.toString('latin1', 0, 3) === 'GIF' ? [b.readUInt16LE(6), b.readUInt16LE(8)] : b[0] === 0xff ? jpeg(b) : webp(b);
const jpeg = (b) => { let i = 2; while (i < b.length) { const m = b[i + 1]; const n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + n; } };
const webp = (b) => { const k = b.toString('latin1', 12, 16); return k === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : k === 'VP8L' ? [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; };
test('s6 R1 R2 upload each kind', async () => {
  const a = await who('author'); for (const [f, t] of [['a.png', 'image/png'], ['a.jpg', 'image/jpeg'], ['a.gif', 'image/gif'], ['a.webp', 'image/webp']]) { const r = ok(await up(f, a.token, { name: 'lie.txt', type: 'text/plain', alt: ' A cat ' }), 201, f).json; assert.equal(r.content_type, t); assert.deepEqual([r.width, r.height], [800, 600]); assert.equal(r.alt.trim(), 'A cat'); assert.ok(r.size > 0 && r.id && r.created_at); assert.equal(String(r.author.id), String(a.id)); const g = ok(await get(r.url), 200); assert.equal(g.headers.get('content-type'), t); assert.deepEqual(size(g.buf), [800, 600]); }
  problem(await up('a.png', (await who(BASIC)).token), 403, 'forbidden'); problem(await up('a.png'), 401, 'unauthorized'); problem(await up('a.png', a.token, { alt: 'x'.repeat(201) }), 422, 'validation_error');
});
test('s6 R2 refused files', async () => {
  const a = await who('author'); for (const f of ['page.png', 'broken.png', 'v.svg']) problem(await up(f, a.token), 415, 'unsupported_media'); problem(await up('big.png', a.token), 413, 'too_large'); problem(await up('huge.png', a.token), 422, 'too_many_pixels');
  const f = new FormData(); f.append('alt', 'x'); problem(await api('POST', '/api/media', { form: f, token: a.token }), 422, 'validation_error');
});
test('s6 R3 how files are served', async () => {
  const a = await who('author'); const secret = `holiday${uid()}`; const r = ok(await up('a.jpg', a.token, { name: `${secret}.jpg` }), 201).json; for (const u of [r.url, r.thumbnail_url]) { assert.ok(u.startsWith('/media/'), u); assert.ok(!u.includes(secret)); const g = ok(await get(u), 200); assert.equal(g.headers.get('x-content-type-options'), 'nosniff'); assert.match(g.headers.get('cache-control') ?? '', /max-age=31536000/); assert.match(g.headers.get('content-type'), /^image\//); }
  assert.deepEqual(size((await get(r.thumbnail_url)).buf), [400, 300]); const s = ok(await up('small.png', a.token), 201).json; assert.deepEqual(size((await get(s.thumbnail_url)).buf), [60, 40]); const n = await get('/media/nope.png'); assert.equal(n.status, 404);
});
test('s6 R3 orientation and EXIF', async () => {
  const r = ok(await up('rotated.jpg', (await who('author')).token), 201).json; assert.deepEqual([r.width, r.height], [600, 800]); for (const [u, s] of [[r.url, [600, 800]], [r.thumbnail_url, [300, 400]]]) { const g = await get(u); assert.deepEqual(size(g.buf), s); assert.ok(!g.buf.includes('SECRETPLACE')); assert.ok(!g.buf.includes('Exif\0\0')); }
});
test('s6 R3 animations stay animated', async () => {
  const frames = (b) => b.toString('latin1').split(b.toString('latin1', 0, 3) === 'GIF' ? '\x21\xf9\x04' : 'ANMF').length - 1; const a = await who('author');
  for (const f of ['anim.gif', 'anim.webp']) { const r = ok(await up(f, a.token), 201, f).json; assert.deepEqual([r.width, r.height], [500, 250]); assert.equal(frames((await get(r.url)).buf), 3, f); assert.deepEqual(size((await get(r.thumbnail_url)).buf), [400, 200]); }
});
test('s6 R4 manage', async () => {
  const a = await person('author'); const b = await person('author'); const e = await who('editor'); const x = ok(await up('a.png', a.token), 201).json; const y = ok(await up('a.png', a.token), 201).json; const z = ok(await up('a.png', b.token), 201).json; const ids = async (t) => (await all('/api/media', t)).map((m) => m.id);
  assert.deepEqual(await ids(a.token), [y.id, x.id]); const l = await ids(e.token); assert.ok([x.id, y.id, z.id].every((i) => l.includes(i))); problem(await get('/api/media'), 401, 'unauthorized'); problem(await get('/api/media', { token: (await who(BASIC)).token }), 403, 'forbidden');
  assert.equal(ok(await patch(`/api/media/${x.id}`, { alt: 'New' }, a.token), 200).json.alt, 'New'); assert.ok([403, 404].includes((await patch(`/api/media/${x.id}`, { alt: 'No' }, b.token)).status)); assert.ok([403, 404].includes((await del(`/api/media/${x.id}`, b.token)).status)); ok(await del(`/api/media/${x.id}`, e.token), 204); assert.equal((await get(x.url)).status, 404); assert.equal((await get(x.thumbnail_url)).status, 404); problem(await patch('/api/media/99999999', { alt: 'x' }, e.token), 404, 'not_found');
});
test('s6 R5 covers', async () => {
  const a = await who('author'); const m = ok(await up('a.png', a.token, { alt: 'Cat' }), 201).json; const p = await write(a.token, { cover_id: m.id }); assert.deepEqual(p.cover, { id: m.id, url: m.url, thumbnail_url: m.thumbnail_url, alt: 'Cat', width: 800, height: 600 }); assert.equal((await write(a.token)).cover, null);
  problem(await del(`/api/media/${m.id}`, a.token), 409, 'media_in_use'); ok(await get(m.url), 200); problem(await post('/api/posts', { title: 'x', cover_id: 99999999 }, a.token), 422, 'validation_error'); assert.ok(ok(await change(p.slug, { title: 'k' }, a.token), 200).json.cover); assert.equal(ok(await change(p.slug, { cover_id: null }, a.token), 200).json.cover, null); ok(await del(`/api/media/${m.id}`, a.token), 204);
});
test('s6 R5 any image of the site is a cover, and shows in lists', async () => {
  const m = ok(await up('small.png', (await who('editor')).token), 201).json; const a = await who('author'); const p = await write(a.token, { cover_id: m.id, status: 'published' }); assert.equal(p.cover.id, m.id); assert.equal((await all('/api/posts')).find((x) => x.slug === p.slug).cover.thumbnail_url, m.thumbnail_url); const f = await fresh(p.slug, (await who('editor')).token); ok(await del(path(p.slug), (await who('editor')).token, f.etag), 204); ok(await del(`/api/media/${m.id}`, (await who('editor')).token), 204);
});
test('s6 R6 images survive a new container', async () => { const m = ok(await up('a.png', (await who('author')).token), 201).json; compose('up', '-d', '--force-recreate', '--no-deps', '--wait', 'api'); await healthy(); ok(await get(m.url), 200); ok(await get(m.thumbnail_url), 200); });
