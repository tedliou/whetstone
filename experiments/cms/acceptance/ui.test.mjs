// Browser tests. They use only addresses, labels, headings and buttons that the specs name; everything else goes through the API.
// accept.mjs --ui runs them in the Playwright image.
import { chromium } from 'playwright';
import { after } from 'node:test';
import { test, assert, get, api, post, patch, ok, person, write, path, change, fresh, uid, until, adminToken, createHash, randomBytes, BASE, STEP } from './lib.mjs';
const IN = STEP >= 9 ? 'Log in' : 'Sign in'; const OUT = STEP >= 9 ? 'Log out' : 'Sign out'; const SITE = STEP >= 9 ? 'Presswork Beta' : 'Presswork';
const browser = await chromium.launch(); after(() => browser.close());
const from = (n) => ({ skip: STEP < n && `from step ${n}` });
const at = (page) => { const u = new URL(page.url()); return decodeURIComponent(u.pathname); };
const open = async (url) => { const page = await (await browser.newContext()).newPage(); page.setDefaultTimeout(15_000); if (url) await page.goto(BASE + url); return page; };
const button = (page, name) => page.getByRole('button', { name, exact: true }).last(); // The header may have one of the same name before it.
const field = (page, name) => page.getByLabel(new RegExp(`^\\s*${name}`, 'i')).first(); // A label may say more after the name.
const see = (page, text) => page.getByText(text).first().waitFor();
async function enter(page, p) { await field(page, 'Email').fill(p.email); await field(page, 'Password').fill(p.password); await button(page, IN).click(); await button(page, OUT).waitFor(); }
async function as(p, url) { const page = await open('/login'); await enter(page, p); if (url) await page.goto(BASE + url); return page; }

test('ui home page', async () => { const page = await open('/'); assert.equal((await page.getByRole('heading', { level: 1 }).first().innerText()).trim(), SITE); await see(page, 'All systems working'); });
test('ui register and sign in', from(2), async () => {
  const p = { email: `${uid()}@example.org`, name: `Una ${uid()}`, password: 'correct horse battery' }; const page = await open('/register'); await field(page, 'Email').fill(p.email); await field(page, 'Name').fill(p.name); await field(page, 'Password').fill(p.password); await button(page, 'Create account').click();
  await until(async () => (await post('/api/sessions', p)).status === 200, 10_000); if (!(await button(page, OUT).waitFor({ timeout: 4000 }).then(() => true, () => false))) { await page.goto(`${BASE}/login`); await enter(page, p); } // The spec leaves open whether registering signs in.
  await see(page, p.name); await page.reload(); await button(page, OUT).waitFor(); await button(page, OUT).click(); await button(page, OUT).waitFor({ state: 'detached' });
});
test('ui back to the page after signing in', from(2), async () => { const page = await open('/account'); await page.waitForURL(/\/login/); await enter(page, await person()); await until(() => at(page) === '/account', 8000); });
test('ui write and publish', from(3), async () => {
  const page = await as(await person('author'), '/admin/posts/new'); const t = `Ui ${uid()}`; await field(page, 'Title').fill(t); await field(page, 'Body').fill('Some **strong** words'); await button(page, 'Publish').click(); await until(async () => (await get(path(t.toLowerCase().replace(' ', '-')))).status === 200, 10_000);
  const v = await open('/'); await v.getByRole('link', { name: t }).first().click(); await v.waitForURL(/\/posts\//); await until(async () => (await v.getByRole('heading', { level: 1 }).first().innerText()).trim() === t, 8000); assert.equal((await v.locator('strong', { hasText: 'strong' }).count()) > 0, true);
});
test('ui a conflict keeps what was typed', from(3), async () => {
  const a = await person('author'); const d = await write(a.token, { body: 'first' }); const page = await as(a, `/admin/posts/${d.slug}`); await until(async () => (await field(page, 'Body').inputValue()) === 'first', 10_000); ok(await change(d.slug, { body: 'from elsewhere' }, a.token), 200); const before = await page.locator('body').innerText();
  await field(page, 'Body').fill('typed by me'); await button(page, 'Save draft').click(); await until(async () => (await page.locator('body').innerText()) !== before, 10_000); assert.match(await page.locator('body').innerText(), /some(one|body)|other|else|changed|conflict|newer|meanwhile/i); assert.equal(await field(page, 'Body').inputValue(), 'typed by me'); assert.equal((await fresh(d.slug, a.token)).body, 'from elsewhere');
});
test('ui search in the address', from(4), async () => {
  const e = await person('editor'); const w = `w${uid()}`; await write(e.token, { status: 'published', title: `Found ${w}` }); const o = await write(e.token, { status: 'published', title: `Unrelated ${uid()}` }); const page = await open('/'); await see(page, o.title); await field(page, 'Search').fill(w); await field(page, 'Search').press('Enter');
  await until(() => page.url().includes(w), 8000); const again = await open(); await again.goto(page.url()); await again.getByRole('link', { name: `Found ${w}` }).first().waitFor(); assert.equal(await again.getByRole('link', { name: o.title }).count(), 0); assert.equal(await field(again, 'Search').inputValue(), w);
});
test('ui a comment waits and is approved', from(5), async () => {
  const a = await person('author'); const p = await write(a.token, { status: 'published' }); const text = `Hello ${uid()}`; const page = await as(await person(), `/posts/${p.slug}`); await field(page, 'Comment').fill(text); await button(page, 'Send').click(); await see(page, 'Waiting for approval'); await see(page, text);
  const mod = await as(a, '/admin/comments'); await see(mod, text); await button(mod, 'Approve').click(); await until(async () => (await get(`${path(p.slug)}/comments`)).json.total === 1, 8000); await see(await open(`/posts/${p.slug}`), text); // An author sees only comments on own posts, so there is one button.
});
test('ui an image and a cover', from(6), async () => {
  const a = await person('author'); const page = await as(a, '/admin/media'); const alt = `Alt ${uid()}`; await field(page, 'Image').setInputFiles(new URL('./fix/a.jpg', import.meta.url).pathname); await field(page, 'Description').fill(alt); await page.getByRole('button', { name: /upload|add|save|send/i }).first().click();
  const m = await until(async () => (await get('/api/media', { token: a.token })).json.items.find((x) => x.alt === alt), 10_000); await page.locator(`img[src*="${m.thumbnail_url}"]`).first().waitFor();
  const p = await write(a.token, { cover_id: m.id, title: `Cover ${uid()}` }); await page.goto(`${BASE}/admin/posts/${p.slug}`); await until(async () => (await field(page, 'Title').inputValue()) === p.title, 8000); await button(page, 'Publish').click(); await until(async () => (await get(path(p.slug))).status === 200, 8000); assert.equal((await fresh(p.slug)).cover?.id, m.id, 'the editor keeps the cover'); // The spec does not say how a cover is picked, so the API sets it.
  const v = await open('/'); await v.locator(`img[src*="${m.thumbnail_url}"]`).first().waitFor(); await v.goto(`${BASE}/posts/${p.slug}`); await v.locator(`img[src*="${m.url}"]`).first().waitFor();
});
test('ui allow an application', from(7), async () => {
  const CB = 'http://127.0.0.1:9999/cb'; const name = `App ${uid()}`; const cl = ok(await post('/api/oauth/clients', { name, redirect_uris: [CB] }, await adminToken()), 201).json; const v = randomBytes(32).toString('base64url');
  const q = new URLSearchParams({ response_type: 'code', client_id: cl.client_id, redirect_uri: CB, scope: 'posts:read', state: 's 1', code_challenge: createHash('sha256').update(v).digest('base64url'), code_challenge_method: 'S256', resource: `${BASE}/mcp` });
  const page = await open(); await page.route(`${CB}**`, (r) => r.fulfill({ body: 'back' })); await page.goto(`${BASE}/oauth/authorize?${q}`); const u = await person(); await enter(page, u); await see(page, name); await button(page, 'Deny').waitFor(); await button(page, 'Allow').click(); await page.waitForURL(`${CB}**`);
  const s = new URL(page.url()).searchParams; assert.equal(s.get('state'), 's 1'); assert.equal(s.get('iss'), BASE); ok(await api('POST', '/api/oauth/token', { form: { grant_type: 'authorization_code', client_id: cl.client_id, redirect_uri: CB, code: s.get('code'), code_verifier: v, resource: `${BASE}/mcp` } }), 200);
  const acc = await as(u, '/account'); await see(acc, name); await acc.getByRole('button', { name: /^Remove/ }).last().click(); await until(async () => (await get('/api/users/me/authorizations', { token: u.token })).json.length === 0, 8000);
});
test('ui earlier versions', from(8), async () => {
  const a = await person('author'); const d = await write(a.token, { title: 'One', body: 'b1' }); ok(await change(d.slug, { title: 'Two', body: 'b2' }, a.token), 200); const page = await as(a, `/admin/posts/${d.slug}`); await see(page, 'Earlier versions'); await page.getByRole('button', { name: /^Restore/ }).last().click(); await until(async () => (await fresh(d.slug, a.token)).body === 'b1', 8000); await until(async () => (await field(page, 'Body').inputValue()) === 'b1', 8000);
});
test('ui an old address leads to the new one', from(9), async () => { const e = await person('editor'); const u = uid(); const p = await write(e.token, { status: 'published', slug: `o-${u}` }); ok(await change(p.slug, { slug: `n-${u}` }, e.token), 200); const page = await open(`/posts/o-${u}`); await until(() => at(page) === `/posts/n-${u}`, 8000); await page.getByRole('heading', { level: 1, name: p.title }).waitFor(); });
