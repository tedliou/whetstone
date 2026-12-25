import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE, PASSWORD, admin, answer, ask, at, cast, change, claims, giveAccess, header, image, is, mcp, people, person, pick, publish, redeem, refresh, refuses, register, send, sign, signIn, suite, unique, unsigned, write } from './lib.mjs'

suite('the site', () => {
  test('1.R1 paths under /api/ go to the backend, all others are the web app', async () => {
    const home = await send(null, 'GET /')
    assert.equal(home.status, 200)
    assert.match(home.type, /^text\/html/)
    for (const path of ['/some/page', '/posts/any', '/admin/posts/new', '/oauth/authorize']) {
      const page = await send(null, `GET ${path}`)
      assert.deepEqual([page.status, page.text], [200, home.text])
    }
    await ask(null, 'GET /api/', 404)
  })

  test('1.R2 the health check', async () => {
    assert.deepEqual(await ask(null, 'GET /api/health', 200), { status: 'ok' })
  })

  test('1.R3 the API describes itself', async () => {
    const { openapi, paths } = await ask(null, 'GET /api/openapi.json', 200)
    assert.match(openapi, /^3\./)
    const known = Object.keys(paths).map((path) => path.replace(/{\w+}/g, '{}'))
    for (const path of ['health', 'users', 'users/me', 'users/{}', 'sessions', 'posts', 'posts/{}', 'categories', 'categories/{}', 'tags', 'posts/{}/comments', 'comments', 'comments/{}', 'media', 'media/{}', 'oauth/clients', 'oauth/authorizations', 'oauth/token', 'users/me/authorizations', 'posts/{}/revisions', 'posts/{}/revisions/{}/restore']) {
      assert.ok(known.includes(`/api/${path}`), path)
    }
  })

  test('1.R7 every error is a problem with a code', async () => {
    await ask(null, 'GET /api/nothing', 404)
    await ask(null, 'POST /api/nothing/at/all', 404, {})
    await ask(null, 'PUT /api/health', '405 method_not_allowed')
    await ask(null, 'GET /api/posts/' + unique(), 404)
    const broken = await fetch(`${BASE}/api/sessions`, { method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' } })
    assert.deepEqual([broken.status, (await broken.json()).code], [422, 'validation_error'])
    const { errors } = await ask(null, 'POST /api/users', 422, {})
    assert.deepEqual(errors.map(({ field }) => field).sort(), ['email', 'name', 'password'])
    assert.ok(errors.every(({ message }) => typeof message === 'string'))
  })
})

suite('accounts', () => {
  test('2.R1 9.R1 a person registers and is a member', async () => {
    const email = `${unique('MiXed')}@Example.com`
    const response = await send(null, 'POST /api/users', { email, name: '  Ann  ', password: PASSWORD })
    const account = is(response, 201)
    assert.deepEqual(Object.keys(account).sort(), ['created_at', 'email', 'id', 'name', 'role'])
    assert.deepEqual(pick(account, 'email', 'name', 'role'), { email: email.toLowerCase(), name: 'Ann', role: 'member' })
    assert.ok(Math.abs(new Date(account.created_at) - Date.now()) < 60_000)
    assert.equal(new URL(response.headers.get('location'), BASE).pathname, `/api/users/${account.id}`)
    await ask(null, 'POST /api/users', '409 email_taken', { email: email.toUpperCase(), name: 'Bob', password: PASSWORD })
    await signIn(email.toUpperCase())
  })

  test('2.R1 9.R2 what a password and a name have to be', async () => {
    const register = (fields) => ({ email: `${unique()}@example.com`, name: 'Ann', password: PASSWORD, ...fields })
    for (const [field, value] of [['password', '123456789'], ['name', '   '], ['name', 'x'.repeat(81)], ['email', 'nobody']]) {
      await refuses(null, 'POST /api/users', register({ [field]: value }), field)
    }
    await ask(null, 'POST /api/users', 201, register({ password: '1234567890', name: ` ${'x'.repeat(80)} ` }))
  })

  test('2.R1 no answer has a password or its hash', async () => {
    const ann = await person()
    const boss = await admin()
    const answers = [
      await send(null, 'POST /api/users', { email: ann.email, name: 'Ann', password: PASSWORD }),
      await send(null, 'POST /api/users', { email: 'x@example.com', name: 'Ann', password: 'horse-123' }),
      await send(null, 'POST /api/sessions', { email: ann.email, password: 'horse-12345' }),
      await send(ann, 'GET /api/users/me'),
      await send(ann, 'PATCH /api/users/me', { password: 'horse-12345', current_password: PASSWORD }),
      await send(boss, 'GET /api/users?per_page=100'),
    ]
    for (const { text } of answers) assert.doesNotMatch(text, /horse-12|argon2/)
  })

  test('2.R2 signing in', async () => {
    const ann = await person()
    const session = await ask(null, 'POST /api/sessions', 200, { email: ann.email, password: PASSWORD })
    assert.deepEqual(session, { access_token: session.access_token, token_type: 'Bearer', expires_in: 900 })
    const wrong = await ask(null, 'POST /api/sessions', '401 invalid_credentials', { email: ann.email, password: 'wrong-wrong' })
    const unknown = await ask(null, 'POST /api/sessions', '401 invalid_credentials', { email: `${unique()}@example.com`, password: PASSWORD })
    assert.deepEqual(wrong, unknown)
  })

  test('2.R3 the token, and those that are refused', async () => {
    const ann = await person()
    const content = claims(ann.token)
    assert.equal(header(ann.token).alg, 'HS256')
    assert.deepEqual(pick(content, 'sub', 'iss', 'aud'), { sub: String(ann.id), iss: BASE, aud: `${BASE}/api` })
    assert.equal(content.exp - content.iat, 900)
    const me = (token) => send({ token }, 'GET /api/users/me')
    is(await me(sign(content)), 200)
    const now = Math.floor(Date.now() / 1000)
    for (const token of [
      'x',
      `${ann.token.slice(0, -4)}AAAA`,
      sign(content, 'another secret that is long enough'),
      unsigned(content),
      sign({ ...content, iat: now - 1000, exp: now - 100 }),
      sign({ ...content, aud: `${BASE}/mcp` }),
      sign({ ...content, iss: 'https://example.com' }),
    ]) {
      is(await me(token), 401)
    }
    await ask(null, 'GET /api/users/me', 401)
    // Also where a visitor would get an answer.
    await ask({ token: 'x' }, 'GET /api/posts', 401)
  })

  test('2.R5 own name and password', async () => {
    const ann = await person()
    const { token, ...account } = ann
    assert.deepEqual(await ask(ann, 'GET /api/users/me', 200), account)
    assert.deepEqual(await ask(ann, 'PATCH /api/users/me', 200, { name: ' Bea ' }), { ...account, name: 'Bea' })
    const password = 'a-new-password'
    for (const current of [{}, { current_password: 'wrong-wrong' }]) {
      await ask(ann, 'PATCH /api/users/me', '403 wrong_password', { password, ...current })
    }
    await refuses(ann, 'PATCH /api/users/me', { password: '123456789', current_password: PASSWORD }, 'password')
    const other = await signIn(ann.email)
    await ask(ann, 'PATCH /api/users/me', 200, { password, current_password: PASSWORD })
    // One of them is from the same second.
    for (const old of [token, other]) await ask({ token: old }, 'GET /api/users/me', 401)
    await ask(null, 'POST /api/sessions', '401 invalid_credentials', { email: ann.email, password: PASSWORD })
    assert.equal((await ask({ token: await signIn(ann.email, password) }, 'GET /api/users/me', 200)).name, 'Bea')
  })

  test('2.R7 9.R1 only admins see everyone and change roles, which counts at once', async () => {
    const [ann, others] = await Promise.all([person(), cast('member', 'author', 'editor')])
    for (const who of [null, ...others]) {
      const status = who ? 403 : 401
      await ask(who, 'GET /api/users', status)
      await ask(who, `PATCH /api/users/${ann.id}`, status, { role: 'editor' })
      await ask(who, `DELETE /api/users/${ann.id}`, status)
    }
    const boss = await admin()
    await write(ann, {}, 403)
    for (const [role, status] of [['author', 201], ['editor', 201], ['admin', 201], ['member', 403]]) {
      assert.equal((await ask(boss, `PATCH /api/users/${ann.id}`, 200, { role })).role, role)
      await write(ann, {}, status)
    }
    for (const role of ['subscriber', 'king']) await refuses(boss, `PATCH /api/users/${ann.id}`, { role }, 'role')
    await ask(boss, 'PATCH /api/users/999999999', 404, { role: 'author' })
  })

  test('2.R8 9.R3 every list has pages of 20, and of 100 at most', async () => {
    const boss = await admin()
    const own = await publish(boss)
    for (const path of ['/api/users', '/api/posts', '/api/media', '/api/comments', `${at(own.slug)}/comments`, `${at(own.slug)}/revisions`]) {
      const list = await ask(boss, `GET ${path}`, 200)
      assert.deepEqual(Object.keys(list).sort(), ['items', 'page', 'per_page', 'total'])
      assert.deepEqual([list.page, list.per_page], [1, 20], path)
      assert.equal((await ask(boss, `GET ${path}?per_page=100`, 200)).per_page, 100)
      for (const query of ['page=0', 'per_page=0', 'per_page=101', 'page=x']) {
        await refuses(boss, `GET ${path}?${query}`, undefined, query.split('=')[0])
      }
    }
  })
})

suite('removed accounts', () => {
  test('9.R6 an admin removes a person, and what they made stays', async () => {
    const [ann, editor, boss] = await people('author', 'editor', 'admin')
    const [draft, post, picture, app] = await Promise.all([write(ann), publish(ann, { body: 'one' }), image(ann), register()])
    const { id: comment } = await ask(ann, `POST ${at(post.slug)}/comments`, 201, { body: 'Mine' })
    // The first version is Ann's, and so is the second one, which the editor replaces.
    await change(ann, draft.slug, { body: 'two' })
    await change(editor, draft.slug, { body: 'three' })
    const access = await giveAccess(ann, app)
    const { code } = await answer(ann, app)
    is(await mcp(access.access_token, 'tools/list'), 200)

    await ask(boss, `DELETE /api/users/${ann.id}`, 204)
    await ask(boss, `DELETE /api/users/${ann.id}`, 404)
    const owner = pick(boss, 'id', 'name')
    for (const { slug } of [draft, post]) assert.deepEqual((await ask(boss, `GET ${at(slug)}`, 200)).author, owner)
    const media = await ask(boss, 'GET /api/media?per_page=100', 200)
    assert.deepEqual(media.items.find(({ id }) => id === picture.id).author, owner)
    const comments = await ask(null, `GET ${at(post.slug)}/comments`, 200)
    assert.deepEqual(pick(comments.items[0], 'id', 'body', 'status', 'author'), { id: comment, body: 'Mine', status: 'approved', author: null })
    const revisions = await ask(boss, `GET ${at(draft.slug)}/revisions`, 200)
    assert.deepEqual(revisions.items.map(({ author }) => author), [null, null])

    await ask(ann, 'GET /api/users/me', 401)
    assert.equal((await mcp(access.access_token, 'tools/list')).status, 401)
    assert.equal((await refresh(app, access.refresh_token)).status, 400)
    assert.equal((await redeem(app, code)).status, 400)
    await ask(null, 'POST /api/sessions', '401 invalid_credentials', { email: ann.email, password: PASSWORD })
    const again = await ask(null, 'POST /api/users', 201, { email: ann.email, name: 'New', password: PASSWORD })
    assert.notEqual(again.id, ann.id)
    await ask(ann, 'GET /api/users/me', 401)
  })

  test('9.R6 nobody removes themselves', async () => {
    const boss = await admin()
    await ask(boss, `DELETE /api/users/${boss.id}`, '409 own_account')
  })
})
