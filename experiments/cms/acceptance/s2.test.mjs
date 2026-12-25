import { test, assert, get, post, patch, problem, ok, person, uid, adminToken, login, claims, jwt, compose, healthy, until, sql, BASE, BASIC, STEP, PER_PAGE, ADMIN } from './lib.mjs';
const reg = (o = {}) => post('/api/users', { email: `${uid()}@example.org`, name: 'Ann', password: 'correct horse battery', ...o });
test('s2 R1 register', async () => {
  const email = `Mixed.${uid()}@Example.ORG`;
  const r = ok(await reg({ email, name: '  Ann Lee  ' }), 201);
  assert.ok(r.headers.get('location')); assert.equal(r.json.email, email.toLowerCase()); assert.equal(r.json.name, 'Ann Lee'); assert.equal(r.json.role, BASIC);
  assert.ok(r.json.id && r.json.created_at); assert.doesNotMatch(r.text, /password|argon|hash/i);
  problem(await reg({ email: email.toUpperCase() }), 409, 'email_taken');
});
test('s2 R1 invalid registrations', async () => {
  const min = STEP >= 9 ? 10 : 12;
  for (const [f, o] of [['password', { password: 'x'.repeat(min - 1) }], ['name', { name: '   ' }], ['name', { name: 'n'.repeat(81) }], ['email', { email: 'nope' }]]) {
    const r = problem(await reg(o), 422, 'validation_error'); assert.ok(r.json.errors.some((e) => e.field.includes(f) && e.message), JSON.stringify(r.json.errors));
  }
  ok(await reg({ password: 'x'.repeat(min), name: 'n'.repeat(80) }), 201);
  const extra = await reg({ role: 'admin' }); if (extra.status === 201) assert.equal(extra.json.role, BASIC);
});
test('s2 R1 same email at the same moment', async () => {
  const email = `${uid()}@example.org`; const rs = await Promise.all([1, 2, 3, 4].map(() => reg({ email })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409, 409, 409]);
});
test('s2 R2 sign in', async () => {
  const p = await person(); const r = ok(await post('/api/sessions', { email: p.email.toUpperCase(), password: p.password }), 200);
  assert.equal(r.json.token_type, 'Bearer'); assert.equal(r.json.expires_in, 900);
  const a = problem(await post('/api/sessions', { email: p.email, password: 'wrong wrong wrong' }), 401, 'invalid_credentials');
  const b = problem(await post('/api/sessions', { email: `${uid()}@example.org`, password: 'wrong wrong wrong' }), 401, 'invalid_credentials');
  assert.equal(a.json.title, b.json.title); assert.equal(a.json.detail, b.json.detail);
});
test('s2 R3 token claims', async () => {
  const p = await person(); const c = claims(p.token);
  assert.equal(c.iss, BASE); assert.deepEqual([c.aud].flat(), [`${BASE}/api`]); assert.equal(c.exp - c.iat, 900); assert.ok(c.sub);
});
test('s2 R3 bad tokens are refused', async () => {
  const p = await person(); const c = claims(p.token); const now = Math.floor(Date.now() / 1000);
  ok(await get('/api/users/me', { token: jwt(c) }), 200, 'the test can sign tokens itself');
  const bad = { none: undefined, garbage: 'abc', unsigned: jwt(c, { alg: 'none' }), secret: jwt(c, { secret: 'other-secret-other-secret-other-secret' }), aud: jwt({ ...c, aud: `${BASE}/mcp` }), iss: jwt({ ...c, iss: 'http://evil.example' }),
    expired: jwt({ ...c, iat: now - 2000, exp: now - 1000 }), noexp: jwt({ ...c, exp: undefined }), nobody: jwt({ ...c, sub: '99999999' }), noaud: jwt({ ...c, aud: undefined }), altered: p.token.slice(0, -3) + (p.token.endsWith('AAA') ? 'BBB' : 'AAA') };
  for (const [k, token] of Object.entries(bad)) { const r = await get('/api/users/me', { token }); assert.equal(r.status, 401, `${k}: ${r.status}`); assert.equal(r.json.code, 'unauthorized', k); assert.match(r.headers.get('www-authenticate') ?? '', /^Bearer/, k); }
});
test('s2 R4 R6 token survives a restart, still one admin', async () => {
  const p = await person(); compose('restart', 'api'); await healthy(); compose('restart', 'api'); await healthy();
  ok(await get('/api/users/me', { token: p.token }), 200);
  const n = []; for (let page = 1; ; page++) { const r = await get(`/api/users?per_page=100&page=${page}`, { token: await adminToken() }); n.push(...r.json.items); if (n.length >= r.json.total) break; }
  assert.deepEqual(n.filter((u) => u.role === 'admin').map((u) => u.email), [ADMIN.email]);
});
test('s2 R5 own account', async () => {
  const p = await person(); assert.equal(ok(await get('/api/users/me', { token: p.token }), 200).json.id, p.id);
  assert.equal(ok(await patch('/api/users/me', { name: 'New Name' }, p.token), 200).json.name, 'New Name');
  problem(await patch('/api/users/me', { password: 'another long password', current_password: 'nope nope nope' }, p.token), 403, 'wrong_password');
  const miss = await patch('/api/users/me', { password: 'another long password' }, p.token); assert.ok([403, 422].includes(miss.status), `${miss.status}`);
  ok(await get('/api/users/me', { token: p.token }), 200);
});
test('s2 R5 password change ends older tokens, same second too', async () => {
  const p = await person(); const t2 = await login(p.email, p.password);
  ok(await patch('/api/users/me', { password: 'another long password', current_password: p.password }, t2), 200);
  const fresh = await login(p.email, 'another long password');
  for (const t of [p.token, t2]) problem(await get('/api/users/me', { token: t }), 401, 'unauthorized');
  ok(await get('/api/users/me', { token: fresh }), 200, 'new token right after the change');
  problem(await post('/api/sessions', { email: p.email, password: p.password }), 401, 'invalid_credentials');
});
test('s2 R5 role and email cannot be changed by oneself', async () => {
  const p = await person(); await patch('/api/users/me', { role: 'admin', email: 'x@example.org' }, p.token);
  const me = await get('/api/users/me', { token: p.token }); assert.equal(me.json.role, BASIC); assert.equal(me.json.email, p.email);
});
test('s2 R7 roles', async () => {
  const p = await person(); const q = await person('editor'); const admin = await adminToken();
  for (const t of [p.token, q.token]) { problem(await get('/api/users', { token: t }), 403, 'forbidden'); problem(await patch(`/api/users/${p.id}`, { role: 'admin' }, t), 403, 'forbidden'); }
  problem(await get('/api/users'), 401, 'unauthorized'); problem(await patch(`/api/users/${p.id}`, { role: 'king' }, admin), 422, 'validation_error'); problem(await patch('/api/users/99999999', { role: 'editor' }, admin), 404, 'not_found');
  ok(await patch(`/api/users/${p.id}`, { role: 'admin' }, admin), 200); ok(await get('/api/users', { token: p.token }), 200, 'counts at once');
  ok(await patch(`/api/users/${p.id}`, { role: 'author' }, admin), 200); problem(await get('/api/users', { token: p.token }), 403, 'forbidden');
});
test('s2 R7 last admin stays, also in a race', async () => {
  const admin = await adminToken(); const me = (await get('/api/users/me', { token: admin })).json; const others = [];
  problem(await patch(`/api/users/${me.id}`, { role: 'editor' }, admin), 409, 'last_admin');
  for (let i = 0; i < 6; i++) {
    const q = await person('admin'); others.push(q);
    const rs = await Promise.all([patch(`/api/users/${me.id}`, { role: 'editor' }, q.token), patch(`/api/users/${q.id}`, { role: 'editor' }, admin)]);
    const a = await get('/api/users', { token: admin }); const b = await get('/api/users', { token: q.token });
    assert.ok(a.status === 200 || b.status === 200, `nobody is admin any more: ${rs.map((r) => r.status)}`);
    if (a.status !== 200) ok(await patch(`/api/users/${me.id}`, { role: 'admin' }, q.token), 200);
    const back = await patch(`/api/users/${q.id}`, { role: 'editor' }, admin); ok(back, 200);
  }
});
test('s2 R8 paging', async () => {
  const admin = await adminToken(); for (let i = 0; i < 3; i++) await person();
  const r = ok(await get('/api/users', { token: admin }), 200).json; assert.equal(r.page, 1); assert.equal(r.per_page, PER_PAGE); assert.ok(r.total >= 4);
  const a = (await get('/api/users?per_page=2', { token: admin })).json; const b = (await get('/api/users?per_page=2&page=2', { token: admin })).json;
  assert.equal(a.items.length, 2); const ids = [...a.items, ...b.items].map((u) => u.id); assert.deepEqual(ids, [...ids].sort((x, y) => (x < y ? -1 : 1))); assert.equal(new Set(ids).size, 4);
  for (const q of ['page=0', 'per_page=0', 'per_page=101', 'page=x']) problem(await get(`/api/users?${q}`, { token: admin }), 422, 'validation_error');
  const far = ok(await get('/api/users?page=9999', { token: admin }), 200).json; assert.deepEqual(far.items, []); assert.equal(far.total, r.total);
});
