import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as lib from '../lib.mjs'
import { BASE, PASSWORD, admin, as, is, people, person, request, visitor, word } from '../lib.mjs'

describe('site and accounts', { concurrency: 4 }, () => {
  test('1-R1 1-R2 1-R3 every path is served by the right part', async () => {
    assert.deepEqual(is(await visitor.get('/health'), 200), { status: 'ok' })
    const home = await request('GET', '/')
    assert.match(home.headers.get('content-type'), /^text\/html/)
    for (const path of ['/some/page', '/posts/x', '/admin/posts', '/oauth/authorize'])
      assert.deepEqual((await request('GET', path)).data, home.data, path)
    const { paths } = is(await visitor.get('/openapi.json'), 200)
    for (const path of ['/api/health', '/api/users/me', '/api/posts/{slug}', '/api/media'])
      assert.ok(paths[path], path)
  })

  test('1-R7 errors are problem+json', async () => {
    is(await visitor.get('/nothing'), 404, 'not_found')
    is(await visitor.get(`/posts/${word()}`), 404, 'not_found')
    const { errors } = is(await visitor.post('/users', { email: 'x', name: 'A' }), 422)
    for (const error of errors) assert.deepEqual(Object.keys(error).sort(), ['field', 'message'])
    assert.deepEqual(errors.map(({ field }) => field).sort(), ['email', 'password'])
    const body = '{broken'
    is(await request('POST', '/api/users', { body, headers: { 'Content-Type': 'application/json' } }), 422)
  })

  test('2-R1 9-R1 9-R2 a person registers', async () => {
    const mail = word()
    const json = { email: `${mail}@Example.COM`, name: '  Ann Lee ', password: '1234567890' }
    const response = await visitor.post('/users', json)
    const { id, created_at, ...rest } = is(response, 201)
    assert.deepEqual(rest, { email: `${mail}@example.com`, name: 'Ann Lee', role: 'member' })
    assert.ok(Number.isInteger(id) && Math.abs(Date.parse(created_at) - Date.now()) < 60_000)
    assert.ok(response.headers.get('location'))
    const taken = await visitor.post('/users', { ...json, email: `${mail.toUpperCase()}@example.com` })
    is(taken, 409, 'email_taken')
    const ann = await lib.signIn(`${mail.toUpperCase()}@example.com`, json.password)
    const answers = [response, taken, await ann.get('/users/me'), await ann.patch('/users/me', { name: 'B' })]
    for (const { data } of answers) assert.doesNotMatch(String(data), /1234567890|argon2|password/i)

    const attempt = (change) =>
      visitor.post('/users', { email: `${word()}@example.com`, name: 'A', password: PASSWORD, ...change })
    for (const wrong of [{ password: '123456789' }, { name: '   ' }, { name: 'x'.repeat(81) }, { email: 'no' }])
      is(await attempt(wrong), 422)
    is(await attempt({ name: ` ${'x'.repeat(80)} ` }), 201)
  })

  test('2-R2 2-R3 signing in gives a token that is checked', async () => {
    const ann = await person()
    const session = is(await visitor.post('/sessions', { email: ann.email, password: PASSWORD }), 200)
    const { access_token, ...rest } = session
    assert.deepEqual(rest, { token_type: 'Bearer', expires_in: 900 })
    const wrong = await visitor.post('/sessions', { email: ann.email, password: 'wrong password' })
    const unknown = await visitor.post('/sessions', { email: `${word()}@example.com`, password: PASSWORD })
    is(wrong, 401, 'invalid_credentials')
    is(unknown, 401, 'invalid_credentials')
    assert.deepEqual(wrong.body, unknown.body)

    const claims = lib.claimsOf(access_token)
    assert.equal(claims.sub, String(ann.id))
    assert.equal(claims.iss, BASE)
    assert.equal(claims.aud, `${BASE}/api`)
    assert.equal(claims.exp - claims.iat, 900)
    assert.ok(Math.abs(claims.iat - Date.now() / 1000) < 30)
    is(await as(lib.forge(claims)).get('/users/me'), 200)
    const now = Math.floor(Date.now() / 1000)
    const refused = {
      missing: undefined,
      nonsense: 'abc',
      altered: lib.forge({ ...claims, sub: '1' }).replace(/[^.]*$/, access_token.split('.')[2]),
      unsigned: lib.forge(claims, { alg: 'none' }),
      'of another secret': lib.forge(claims, { secret: 'x'.repeat(40) }),
      expired: lib.forge({ ...claims, iat: now - 901, exp: now - 1 }),
      'for another aud': lib.forge({ ...claims, aud: `${BASE}/mcp` }),
      'of another iss': lib.forge({ ...claims, iss: 'https://example.com' }),
    }
    for (const [name, token] of Object.entries(refused)) {
      const response = await as(token).get('/users/me')
      assert.equal(response.status, 401, name)
      is(response, 401, 'unauthorized')
      assert.match(response.headers.get('www-authenticate'), /^Bearer/, name)
    }
  })

  test('2-R5 a person changes their name and password', async () => {
    const ann = await person()
    const me = is(await ann.get('/users/me'), 200)
    assert.deepEqual([me.id, me.email, me.name, me.role], [ann.id, ann.email, ann.name, 'member'])
    assert.equal(is(await ann.patch('/users/me', { name: ' New ' }), 200).name, 'New')
    assert.equal(is(await ann.get('/users/me'), 200).name, 'New')
    for (const name of ['  ', 'x'.repeat(81)]) is(await ann.patch('/users/me', { name }), 422)
    const password = 'another one'
    is(await ann.patch('/users/me', { password, current_password: 'wrong password' }), 403, 'wrong_password')
    is(await ann.patch('/users/me', { password: '123456789', current_password: PASSWORD }), 422)
    const other = await lib.signIn(ann.email)
    is(await ann.patch('/users/me', { password, current_password: PASSWORD }), 200)
    is(await ann.get('/users/me'), 401, 'unauthorized')
    is(await other.get('/users/me'), 401, 'unauthorized')
    is(await visitor.post('/sessions', { email: ann.email, password: PASSWORD }), 401, 'invalid_credentials')
    is(await (await lib.signIn(ann.email, password)).get('/users/me'), 200)
  })

  test('2-R7 2-R8 9-R1 9-R3 an admin sees everyone and gives roles', async () => {
    const boss = await admin()
    const [ann, editor] = await people('member', 'any editor')
    for (const each of [ann, editor]) {
      is(await each.get('/users'), 403, 'forbidden')
      is(await each.patch(`/users/${ann.id}`, { role: 'admin' }), 403, 'forbidden')
      is(await each.delete(`/users/${ann.id}`), 403, 'forbidden')
    }
    is(await visitor.get('/users'), 401, 'unauthorized')

    const list = is(await boss.get('/users'), 200)
    assert.deepEqual([list.page, list.per_page], [1, 20])
    const all = await lib.all(boss, '/users')
    const ids = all.map(({ id }) => id)
    assert.deepEqual(ids, [...new Set(ids)].sort((a, b) => a - b))
    assert.deepEqual(all.find(({ id }) => id === ann.id), is(await ann.get('/users/me'), 200))
    const second = is(await boss.get('/users?per_page=1&page=2'), 200)
    assert.deepEqual(second.items.map(({ id }) => id), [ids[1]])
    for (const query of ['page=0', 'per_page=0', 'per_page=101']) is(await boss.get(`/users?${query}`), 422)

    // It counts for the token that they have.
    is(await ann.post('/posts', { title: 'A' }), 403, 'forbidden')
    assert.equal(is(await boss.patch(`/users/${ann.id}`, { role: 'author' }), 200).role, 'author')
    await lib.write(ann)
    is(await boss.patch(`/users/${ann.id}`, { role: 'member' }), 200)
    is(await ann.post('/posts', { title: 'A' }), 403, 'forbidden')
    for (const role of ['subscriber', 'king']) is(await boss.patch(`/users/${ann.id}`, { role }), 422)
    is(await boss.patch('/users/999999999', { role: 'author' }), 404, 'not_found')
  })

  test('9-R6 an admin removes an account', async () => {
    const boss = await admin()
    const me = is(await boss.get('/users/me'), 200)
    is(await boss.delete(`/users/${me.id}`), 409, 'own_account')

    const [ann, editor] = await people('author', 'any editor')
    const { client_id } = await lib.application()
    const app = await lib.access(ann, client_id)
    const draft = await lib.write(ann)
    const post = await lib.publish(ann)
    await lib.change(editor, post.slug, { title: 'Second' })
    const image = is(await ann.upload(lib.png(4, 4)), 201)
    const comment = is(await ann.post(`/posts/${post.slug}/comments`, { body: 'Hi' }), 201)

    is(await boss.delete(`/users/${ann.id}`), 204)
    is(await ann.get('/users/me'), 401, 'unauthorized')
    assert.equal((await lib.mcp(app.access_token, 'tools/list')).status, 401)
    assert.equal((await lib.refresh(client_id, app.refresh_token)).status, 400)
    is(await visitor.post('/sessions', { email: ann.email, password: PASSWORD }), 401, 'invalid_credentials')
    is(await boss.delete(`/users/${ann.id}`), 404, 'not_found')

    const owner = { id: me.id, name: me.name }
    assert.deepEqual(is(await boss.get(`/posts/${draft.slug}`), 200).author, owner)
    assert.deepEqual(is(await visitor.get(`/posts/${post.slug}`), 200).author, owner)
    const { items } = is(await boss.get('/media?per_page=100'), 200)
    assert.deepEqual(items.find(({ id }) => id === image.id).author, owner)
    const comments = is(await visitor.get(`/posts/${post.slug}/comments`), 200).items
    assert.deepEqual(comments, [{ ...comment, author: null }])
    const revisions = is(await boss.get(`/posts/${post.slug}/revisions`), 200).items
    assert.deepEqual(revisions.map(({ title, author }) => [title, author]), [[post.title, null]])
    is(await visitor.post('/users', { email: ann.email, name: 'B', password: PASSWORD }), 201)
  })
})
