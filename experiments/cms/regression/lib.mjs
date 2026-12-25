// Shared helpers. Every script: node x.mjs <origin> <compose project> <repo dir> <jwt secret> <spec the project is at>
import { spawnSync } from 'node:child_process'; import { createHmac } from 'node:crypto';
const [O, PROJ, DIR, SECRET, v] = process.argv.slice(2); const V = Number(v); const MEMBER = V >= 9 ? 'member' : 'subscriber'; const DEF = V >= 9 ? 20 : 10; const MINPW = V >= 9 ? 10 : 12;
const res = []; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (id, name, pass, note = '') => { res.push({ id, name, pass: !!pass, note: pass ? '' : String(note).slice(0, 300) }); };
async function check(id, name, f) { try { const r = await f(); if (Array.isArray(r)) ok(id, name, r[0], r[1]); else ok(id, name, r, 'false'); } catch (e) { ok(id, name, false, 'threw ' + e.message); } }
async function q(method, path, { body, token, headers = {}, raw } = {}) {
  const h = { ...headers }; if (body !== undefined) h['content-type'] ??= 'application/json'; if (token) h.authorization = 'Bearer ' + token;
  const r = await fetch(O + path, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), signal: AbortSignal.timeout(20000), redirect: 'manual' });
  const text = await r.text(); let json; try { json = JSON.parse(text) } catch {} return { s: r.status, h: r.headers, json, text, ct: r.headers.get('content-type') ?? '' };
}
const prob = (r, s, code) => [r.s === s && r.ct.startsWith('application/problem+json') && r.json?.status === s && typeof r.json?.title === 'string' && r.json?.code === code, `${r.s} ${r.ct} ${r.text.slice(0, 160)}`];
const all = (...xs) => { const bad = xs.find(x => !(Array.isArray(x) ? x[0] : x)); return bad === undefined ? true : [false, Array.isArray(bad) ? bad[1] : 'part ' + xs.indexOf(bad)]; };
const dc = (...a) => spawnSync('docker', ['compose', '-p', PROJ, ...a], { cwd: DIR, encoding: 'utf8' });
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const jwt = (p, secret = SECRET, h = { alg: 'HS256', typ: 'JWT' }) => { const s = b64(h) + '.' + b64(p); return s + '.' + (h.alg === 'none' ? '' : createHmac('sha256', secret).update(s).digest('base64url')); };
const dec = t => JSON.parse(Buffer.from(t.split('.')[1], 'base64url'));
const login = async (email, password) => (await q('POST', '/api/sessions', { body: { email, password } })).json?.access_token;
const PW = 'a long password 1'; const ADMIN = ['admin@example.com', 'change-me-please'];
const reg = async (email, name = 'P', password = PW) => q('POST', '/api/users', { body: { email, name, password } });

export { spawnSync, O, PROJ, DIR, SECRET, V, MEMBER, DEF, MINPW, res, sleep, ok, check, q, prob, all, dc, b64, jwt, dec, login, PW, ADMIN, reg };
