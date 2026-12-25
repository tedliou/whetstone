import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export { test, assert, createHash, randomBytes };

export const BASE = process.env.BASE; // PUBLIC_URL too
export const STEP = Number(process.env.STEP ?? 9);
export const REPO = process.env.REPO;
export const SECRET = process.env.JWT_SECRET;
export const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
export const BASIC = STEP >= 9 ? 'member' : 'subscriber';
export const PER_PAGE = STEP >= 9 ? 20 : 10;
export const uid = () => randomBytes(5).toString('hex');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function compose(...args) {
  return execFileSync('docker', ['compose', ...args], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
}
export function sql(q) {
  // Only for tests that need data the API cannot make. Credentials come from the container itself.
  return compose('exec', '-T', 'db', 'sh', '-c', `mysql --default-character-set=utf8mb4 -N -uroot -p"$MYSQL_ROOT_PASSWORD" -e '${q}'`);
}

export async function api(method, path, { token, body, headers = {}, form, raw, redirect = 'manual', base = BASE } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let b = raw;
  if (form instanceof FormData) b = form;
  else if (form) { b = new URLSearchParams(form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  else if (body !== undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  const r = await fetch(base + (path.startsWith('/') ? path : `/${path}`), { method, headers: h, body: b, redirect, signal: AbortSignal.timeout(30_000) });
  const buf = Buffer.from(await r.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, headers: r.headers, json, text, buf, etag: r.headers.get('etag') };
}
export const get = (p, o) => api('GET', p, o);
export const post = (p, body, token, o = {}) => api('POST', p, { body, token, ...o });
export const patch = (p, body, token, etag) => api('PATCH', p, { body, token, headers: etag ? { 'If-Match': etag } : {} });
export const del = (p, token, etag) => api('DELETE', p, { token, headers: etag ? { 'If-Match': etag } : {} });

export function ok(r, status, note = '') {
  assert.equal(r.status, status, `${note} expected ${status}, got ${r.status}: ${r.text.slice(0, 300)}`);
  return r;
}
export function problem(r, status, code) {
  ok(r, status, code);
  assert.match(r.headers.get('content-type') ?? '', /application\/problem\+json/);
  assert.equal(r.json.status, status);
  assert.equal(typeof r.json.title, 'string');
  if (code) assert.equal(r.json.code, code);
  return r;
}

let admin;
export async function adminToken() {
  if (admin && admin.until > Date.now()) return admin.token;
  const r = ok(await post('/api/sessions', ADMIN), 200, 'admin signs in');
  admin = { token: r.json.access_token, until: Date.now() + 10 * 60_000 };
  return admin.token;
}
export async function login(email, password) { return ok(await post('/api/sessions', { email, password }), 200, 'sign in').json.access_token; }
export async function person(role = BASIC, name = `P ${uid()}`) {
  const email = `${uid()}@example.org`; const password = 'correct horse battery';
  const r = ok(await post('/api/users', { email, name, password }), 201, 'register');
  if (role !== BASIC) ok(await patch(`/api/users/${r.json.id}`, { role }, await adminToken()), 200, 'set role');
  return { id: r.json.id, email, name, password, role, token: await login(email, password) };
}
export async function write(token, fields = {}) {
  const r = ok(await post('/api/posts', { title: `T ${uid()}`, body: 'text', ...fields }, token), 201, 'create post');
  return { ...r.json, etag: r.etag };
}
export const path = (slug) => `/api/posts/${encodeURIComponent(slug)}`;
export async function fresh(slug, token) { const r = ok(await get(path(slug), { token }), 200, 'read post'); return { ...r.json, etag: r.etag }; }
export async function change(slug, fields, token) { const p = await fresh(slug, token); return patch(path(slug), fields, token, p.etag); }
export async function all(url, token) {
  const items = []; const sep = url.includes('?') ? '&' : '?';
  for (let page = 1; ; page++) {
    const r = ok(await get(`${url}${sep}per_page=100&page=${page}`, { token }), 200, url);
    items.push(...r.json.items);
    if (items.length >= r.json.total || !r.json.items.length) return items;
  }
}
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
export const claims = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
export function jwt(payload, { alg = 'HS256', secret = SECRET } = {}) {
  const head = `${b64({ alg, typ: 'JWT' })}.${b64(payload)}`;
  const sig = alg === 'none' ? '' : createHmac('sha256', secret).update(head).digest('base64url');
  return `${head}.${sig}`;
}
export async function until(fn, ms = 30_000, every = 500) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await sleep(every); }
  throw new Error(`timed out: ${last?.message ?? last}`);
}
export const healthy = () => until(async () => (await get('/api/health')).status === 200, 120_000);
