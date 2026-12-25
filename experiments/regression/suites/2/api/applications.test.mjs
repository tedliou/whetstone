import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as lib from '../lib.mjs'
import {
  BASE, BOTH, PASSWORD, REDIRECT, access, admin, answer, application, as, asking, claimsOf, code, is, mcp,
  people, person, publish, redeem, refresh, request, sleep, tokens, tool, use, visitor, word, write,
} from '../lib.mjs'

const works = async ({ access_token }) => (await mcp(access_token, 'tools/list')).status === 200
/** An error in the way of RFC 6749. */
function fails(response, error) {
  assert.equal(response.status, 400, response.what)
  assert.match(response.headers.get('content-type'), /^application\/json/)
  assert.equal(response.body.error, error, response.what)
}

describe('applications', { concurrency: 4 }, () => {
  test('7-R9 a code works for 60 seconds', async () => {
    const member = await person()
    const { client_id } = await application()
    const [early, late] = [await code(member, client_id), await code(member, client_id)]
    await sleep(50_000)
    assert.equal((await redeem(client_id, early)).status, 200)
    await sleep(12_000)
    fails(await redeem(client_id, late), 'invalid_grant')
  })

  test('7-R3 7-R5 the metadata', async () => {
    const resource = await request('GET', '/.well-known/oauth-protected-resource/mcp')
    assert.equal(resource.status, 200)
    assert.equal(resource.body.resource, `${BASE}/mcp`)
    assert.deepEqual(resource.body.authorization_servers, [BASE])
    assert.deepEqual(resource.body.scopes_supported, ['posts:read', 'posts:write'])
    const { status, body } = await request('GET', '/.well-known/oauth-authorization-server')
    assert.equal(status, 200)
    const expected = {
      issuer: BASE,
      authorization_endpoint: `${BASE}/oauth/authorize`,
      token_endpoint: `${BASE}/api/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true,
    }
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(body[key], value, key)
  })

  test('7-R6 an admin registers applications', async () => {
    const [boss, [editor]] = [await admin(), await people('any editor')]
    const uris = ['https://a.example/cb?x=1', 'http://127.0.0.1:1/cb', 'http://localhost/cb']
    const json = { name: word(), redirect_uris: uris }
    is(await visitor.post('/oauth/clients', json), 401, 'unauthorized')
    is(await editor.post('/oauth/clients', json), 403, 'forbidden')
    is(await editor.get('/oauth/clients'), 403, 'forbidden')
    const { client_id, ...rest } = is(await boss.post('/oauth/clients', json), 201)
    assert.deepEqual(rest, json)
    assert.ok(client_id)
    for (const uri of ['http://a.example/cb', 'https://a.example/cb#x', 'javascript:alert(1)', 'cb'])
      is(await boss.post('/oauth/clients', { ...json, redirect_uris: [uri] }), 422)
    const find = async () => is(await boss.get('/oauth/clients'), 200).find((each) => each.client_id === client_id)
    assert.deepEqual(await find(), { client_id, ...json })
    is(await editor.delete(`/oauth/clients/${client_id}`), 403, 'forbidden')
    is(await boss.delete(`/oauth/clients/${client_id}`), 204)
    assert.equal(await find(), undefined)

    const app = await application()
    const held = await access(editor, app.client_id)
    const unused = await code(editor, app.client_id)
    assert.ok(await works(held))
    is(await boss.delete(`/oauth/clients/${app.client_id}`), 204)
    assert.ok(!(await works(held)))
    assert.equal((await refresh(app.client_id, held.refresh_token)).status, 400)
    assert.equal((await redeem(app.client_id, unused)).status, 400)
  })

  test('7-R7 7-R8 a person answers an application', async () => {
    const member = await person()
    const { client_id } = await application()
    const ask = asking(client_id)
    is(await visitor.post('/oauth/authorizations', { ...ask, approve: true }), 401, 'unauthorized')
    const yes = await answer(member, { ...ask, approve: true })
    assert.ok(yes.code)
    assert.deepEqual({ ...yes, code: 0 }, { code: 0, state: ask.state, iss: BASE })
    const no = { error: 'access_denied', state: ask.state, iss: BASE }
    assert.deepEqual(await answer(member, { ...ask, approve: false }), no)

    const post = (change) => member.post('/oauth/authorizations', { ...ask, approve: true, ...change })
    is(await post({ client_id: 'nobody' }), 400, 'invalid_client')
    for (const redirect_uri of [`${REDIRECT}/`, `${REDIRECT}?a=1`, 'http://127.0.0.1:7778/callback', 'https://evil.example/', undefined])
      is(await post({ redirect_uri }), 400, 'invalid_redirect_uri')
    const mistakes = [
      [{ code_challenge: undefined }, 'invalid_request'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ code_challenge_method: undefined }, 'invalid_request'],
      [{ scope: 'posts:read all' }, 'invalid_scope'],
      [{ scope: undefined }, 'invalid_scope'],
      [{ resource: `${BASE}/api` }, 'invalid_target'],
      [{ response_type: 'token' }, 'unsupported_response_type'],
    ]
    for (const [change, error] of mistakes) {
      const { error_description, ...sent } = await answer(member, { ...ask, approve: true, ...change })
      assert.deepEqual(sent, { error, state: ask.state, iss: BASE })
    }
  })

  test('7-R9 7-R11 a code works once', async () => {
    const member = await person()
    const { client_id } = await application()
    const first = await code(member, client_id)
    const response = await redeem(client_id, first)
    assert.equal(response.status, 200, response.what)
    assert.match(response.headers.get('cache-control'), /no-store/)
    const { access_token, refresh_token, ...rest } = response.body
    assert.deepEqual(rest, { token_type: 'Bearer', expires_in: 900, scope: BOTH })
    const claims = claimsOf(access_token)
    assert.deepEqual([claims.aud, claims.exp - claims.iat], [`${BASE}/mcp`, 900])
    assert.ok(await works(response.body))
    is(await as(access_token).get('/users/me'), 401, 'unauthorized')
    assert.equal((await mcp(member.token, 'tools/list')).status, 401)

    fails(await redeem(client_id, first), 'invalid_grant')
    assert.ok(!(await works(response.body)))
    fails(await refresh(client_id, refresh_token), 'invalid_grant')

    const other = (await application()).client_id
    const wrong = [
      { client_id: other },
      { redirect_uri: 'https://app.example.com/cb' },
      { code_verifier: 'w'.repeat(50) },
    ]
    for (const change of wrong) fails(await redeem(client_id, await code(member, client_id), change), 'invalid_grant')
    fails(await redeem(client_id, 'nonsense'), 'invalid_grant')
    fails(await tokens({ grant_type: 'password', client_id }), 'unsupported_grant_type')
    fails(await tokens({ client_id }), 'invalid_request')
  })

  test('7-R10 a refresh token works once', async () => {
    const member = await person()
    const { client_id } = await application()
    const one = await access(member, client_id)
    const narrow = await refresh(client_id, one.refresh_token, { scope: 'posts:read' })
    assert.equal(narrow.status, 200, narrow.what)
    assert.equal(narrow.body.scope, 'posts:read')
    assert.equal((await tool(narrow.body.access_token, 'create_draft', { title: 'A', body: '' })).status, 403)
    // The refresh token still holds both.
    const wide = (await refresh(client_id, narrow.body.refresh_token)).body
    assert.equal(wide.scope, BOTH)
    assert.notEqual(wide.refresh_token, narrow.body.refresh_token)
    assert.ok(await works(wide))
    const small = await access(member, client_id, 'posts:read')
    fails(await refresh(client_id, small.refresh_token, { scope: BOTH }), 'invalid_scope')

    // An old one ends everything of the same approval, and nothing else.
    fails(await refresh(client_id, one.refresh_token), 'invalid_grant')
    for (const each of [one, narrow.body, wide]) assert.ok(!(await works(each)))
    fails(await refresh(client_id, wide.refresh_token), 'invalid_grant')
    assert.ok(await works(small))

    const { refresh_token } = await access(member, client_id)
    fails(await refresh((await application()).client_id, refresh_token), 'invalid_grant')
    const twice = await access(member, client_id)
    const both = await Promise.all([1, 2].map(() => refresh(client_id, twice.refresh_token)))
    assert.ok(both.filter(({ status }) => status === 200).length <= 1)
  })

  test('7-R11 7-R12 a person ends the access of applications', async () => {
    const [member, other] = await people('member', 'any member')
    const [one, two] = [await application(), await application()]
    const list = async () => is(await member.get('/users/me/authorizations'), 200)
    is(await visitor.get('/users/me/authorizations'), 401, 'unauthorized')
    assert.deepEqual(await list(), [])
    const held = [
      await access(member, one.client_id, 'posts:read'),
      await access(member, one.client_id, 'posts:write'),
      await access(member, two.client_id, 'posts:read'),
    ]
    const foreign = await access(other, one.client_id)
    const sorted = (await list()).sort((a) => (a.client_id === one.client_id ? -1 : 1))
    for (const each of sorted) {
      assert.ok(Date.parse(each.created_at))
      delete each.created_at
    }
    assert.deepEqual(sorted, [
      { client_id: one.client_id, name: one.name, scopes: ['posts:read', 'posts:write'] },
      { client_id: two.client_id, name: two.name, scopes: ['posts:read'] },
    ])

    const unused = await code(member, one.client_id)
    is(await member.delete(`/users/me/authorizations/${one.client_id}`), 204)
    assert.deepEqual((await list()).map(({ client_id }) => client_id), [two.client_id])
    assert.deepEqual(await Promise.all([...held, foreign].map(works)), [false, false, true, true])
    fails(await refresh(one.client_id, held[0].refresh_token), 'invalid_grant')
    fails(await redeem(one.client_id, unused), 'invalid_grant')

    const last = await code(member, two.client_id)
    is(await member.patch('/users/me', { password: 'another one', current_password: PASSWORD }), 200)
    assert.ok(!(await works(held[2])))
    fails(await refresh(two.client_id, held[2].refresh_token), 'invalid_grant')
    fails(await redeem(two.client_id, last), 'invalid_grant')
    assert.ok(await works(foreign))
  })

  test('7-R1 7-R2 the tools give the posts of the API', async () => {
    const [ann, bob, editor] = await people('author', 'author', 'any editor')
    const { access_token } = await access(ann, (await application()).client_id)
    const listed = await mcp(access_token, 'tools/list')
    assert.equal(listed.headers.get('mcp-session-id'), null)
    const text = String(listed.data)
    for (const name of ['search_posts', 'get_post', 'create_draft']) assert.ok(text.includes(`"${name}"`))

    const w = word()
    const posts = []
    for (let n = 0; n < 21; n++) posts.push(await publish(editor, { title: `${w} ${n}`, tags: ['x'] }))
    const draft = await write(ann, { title: `${w} draft` })
    for (const page of [1, 2]) {
      const expected = is(await visitor.get(`/posts?q=${w}&page=${page}`), 200)
      assert.equal(expected.total, 21)
      assert.deepEqual(await use(access_token, 'search_posts', { query: w, page }), expected)
    }
    assert.equal((await use(access_token, 'search_posts', { query: w })).page, 1)
    const own = is(await ann.get(`/posts/${draft.slug}`), 200)
    assert.deepEqual(await use(access_token, 'get_post', { slug: draft.slug }), own)

    const made = await use(access_token, 'create_draft', { title: `${w} made`, body: '*Hi*', tags: ['API'] })
    assert.deepEqual([made.status, made.author.id, made.body, made.tags], ['draft', ann.id, '*Hi*', ['api']])
    assert.deepEqual(is(await ann.get(`/posts/${made.slug}`), 200), made)
    assert.equal((await use(access_token, 'create_draft', { title: word(), body: '' })).status, 'draft')

    // Failures, and the rights of the person now.
    const foreign = await write(bob)
    for (const slug of [word(), foreign.slug]) assert.match(await use(access_token, 'get_post', { slug }), /not_found/)
    assert.match(await use(access_token, 'create_draft', { title: ' ', body: '' }), /validation_error/)
    const role = async (role) => is(await (await admin()).patch(`/users/${ann.id}`, { role }), 200)
    await role('editor')
    assert.equal((await use(access_token, 'get_post', { slug: foreign.slug })).slug, foreign.slug)
    await role('member')
    assert.match(await use(access_token, 'create_draft', { title: 'A', body: '' }), /forbidden/)
  })

  test('7-R3 7-R4 the tools need a token with the scope', async () => {
    const ann = await person('author')
    const { client_id } = await application()
    const { access_token } = await access(ann, client_id)
    const claims = claimsOf(access_token)
    const past = { iat: claims.iat - 1000, exp: claims.iat - 100 }
    assert.ok(await works({ access_token: lib.forge(claims) }))
    for (const token of [undefined, 'abc', lib.forge({ ...claims, ...past }), lib.forge(claims, { secret: 'x'.repeat(40) })]) {
      const response = await mcp(token, 'tools/list')
      assert.equal(response.status, 401)
      const header = response.headers.get('www-authenticate')
      assert.match(header, /^Bearer /)
      assert.ok(header.includes(`resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`), header)
      assert.match(header, /[ ,]scope="posts:read posts:write"/)
    }
    const calls = {
      search_posts: [{ query: 'a' }, 'posts:read'],
      get_post: [{ slug: (await write(ann)).slug }, 'posts:read'],
      create_draft: [{ title: 'A', body: '' }, 'posts:write'],
    }
    for (const scope of ['posts:read', 'posts:write']) {
      const { access_token } = await access(ann, client_id, scope)
      for (const [name, [args, needed]] of Object.entries(calls)) {
        const response = await tool(access_token, name, args)
        assert.equal(response.status, scope === needed ? 200 : 403, response.what)
        if (scope === needed) continue
        const header = response.headers.get('www-authenticate')
        assert.match(header, /error="insufficient_scope"/)
        assert.ok(header.includes(`scope="${needed}"`), header)
      }
    }
  })
})
