import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BACK, BASE, PASSWORD, RESOURCE, answer, ask, at, cast, claims, exchange, failsWith, giveAccess, is, mcp, person, pick, publish, redeem, refresh, refuses, register, send, sign, suite, tool, unique, wish, write } from './lib.mjs'

const works = async (token, status = 200) => assert.equal((await mcp(token, 'tools/list')).status, status)

suite('giving access', () => {
  test('7.R5 7.R3 the metadata', async () => {
    const server = await ask(null, 'GET /.well-known/oauth-authorization-server', 200)
    assert.deepEqual(server, {
      ...server,
      issuer: BASE,
      authorization_endpoint: `${BASE}/oauth/authorize`,
      token_endpoint: `${BASE}/api/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true,
    })
    const resource = await ask(null, 'GET /.well-known/oauth-protected-resource/mcp', 200)
    assert.deepEqual(resource, { ...resource, resource: RESOURCE, authorization_servers: [BASE], scopes_supported: ['posts:read', 'posts:write'] })
  })

  test('7.R6 an admin registers and removes applications', async () => {
    const [ann, editor, admin] = await cast('author', 'editor', 'admin')
    const name = unique('App ')
    const redirect_uris = ['https://example.com/back', 'http://localhost:1234/', 'http://127.0.0.1/a?b=c']
    for (const [who, status] of [[null, 401], [ann, 403], [editor, 403]]) {
      await ask(who, 'POST /api/oauth/clients', status, { name, redirect_uris })
      await ask(who, 'GET /api/oauth/clients', status)
    }
    const app = await register({ name, redirect_uris: [...redirect_uris, BACK] })
    assert.deepEqual(app, { client_id: app.client_id, name, redirect_uris: [...redirect_uris, BACK] })
    for (const uri of ['http://example.com/', 'https://example.com/#a', 'javascript:alert(1)', 'x']) {
      await refuses(admin, 'POST /api/oauth/clients', { name, redirect_uris: [uri] }, 'redirect_uris')
    }
    const all = async () => (await ask(admin, 'GET /api/oauth/clients', 200)).filter(({ client_id }) => client_id === app.client_id)
    assert.deepEqual(await all(), [app])
    const access = await giveAccess(ann, app)
    const { code } = await answer(ann, app)
    await works(access.access_token)
    await ask(editor, `DELETE /api/oauth/clients/${app.client_id}`, 403)
    await ask(admin, `DELETE /api/oauth/clients/${app.client_id}`, 204)
    assert.deepEqual(await all(), [])
    await works(access.access_token, 401)
    for (const response of [await refresh(app, access.refresh_token), await redeem(app, code)]) assert.equal(response.status, 400)
    await ask(ann, 'POST /api/oauth/authorizations', '400 invalid_client', { ...wish(app), approve: true })
  })

  test('7.R7 the answer of a person goes back to the application', async () => {
    const [ann] = await cast('member')
    const app = await register()
    await ask(null, 'POST /api/oauth/authorizations', 401, { ...wish(app), approve: true })
    const yes = await answer(ann, app)
    assert.deepEqual(yes, { code: yes.code, state: 'the state', iss: BASE })
    assert.ok(yes.code)
    assert.deepEqual(await answer(ann, app, { approve: false }), { error: 'access_denied', state: 'the state', iss: BASE })
  })

  test('7.R8 requests that are wrong', async () => {
    const [ann] = await cast('member')
    const app = await register()
    for (const [fields, code] of [
      [{ client_id: 'unknown' }, 'invalid_client'],
      [{ redirect_uri: `${BACK}&b=2` }, 'invalid_redirect_uri'],
      [{ redirect_uri: BACK.toUpperCase() }, 'invalid_redirect_uri'],
      [{ redirect_uri: undefined }, 'invalid_redirect_uri'],
    ]) {
      await ask(ann, 'POST /api/oauth/authorizations', `400 ${code}`, { ...wish(app), approve: true, ...fields })
    }
    for (const [fields, error] of [
      [{ code_challenge: undefined }, 'invalid_request'],
      [{ code_challenge_method: undefined }, 'invalid_request'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ scope: undefined }, 'invalid_scope'],
      [{ scope: 'posts:read users:write' }, 'invalid_scope'],
      [{ resource: `${BASE}/api` }, 'invalid_target'],
      [{ response_type: 'token' }, 'unsupported_response_type'],
    ]) {
      assert.deepEqual(await answer(ann, app, fields), { error, state: 'the state', iss: BASE }, JSON.stringify(fields))
    }
  })
})

suite('tokens of applications', () => {
  test('7.R9 a code works once, and with the right values', async () => {
    const [ann] = await cast('member')
    const [app, other] = [await register({ redirect_uris: [BACK, 'https://example.com/'] }), await register()]
    const { code } = await answer(ann, app, { scope: 'posts:read' })
    const response = await redeem(app, code)
    const tokens = is(response, 200)
    assert.deepEqual(tokens, { ...pick(tokens, 'access_token', 'refresh_token'), token_type: 'Bearer', expires_in: 900, scope: 'posts:read' })
    assert.ok(tokens.refresh_token)
    assert.match(response.headers.get('cache-control'), /no-store/)
    await works(tokens.access_token)
    // A second use ends what came from the first.
    failsWith(await redeem(app, code), 'invalid_grant')
    await works(tokens.access_token, 401)
    failsWith(await refresh(app, tokens.refresh_token), 'invalid_grant')

    for (const fields of [{ code_verifier: 'x'.repeat(43) }, { redirect_uri: 'https://example.com/' }, { client_id: other.client_id }, { code: 'x' }]) {
      failsWith(await redeem(app, (await answer(ann, app)).code, fields), 'invalid_grant')
    }
    const missing = await redeem(app, (await answer(ann, app)).code, { code_verifier: undefined })
    assert.equal(missing.status, 400)
    assert.ok(missing.body.error)
    failsWith(await exchange({ grant_type: 'password', client_id: app.client_id }), 'unsupported_grant_type')
    failsWith(await exchange({}), 'invalid_request')
  })

  test('7.R10 a refresh token works once, and for no more than was given', async () => {
    const [ann] = await cast('member')
    const app = await register()
    const first = await giveAccess(ann, app)
    const second = is(await refresh(app, first.refresh_token, { scope: 'posts:read' }), 200)
    assert.deepEqual(pick(second, 'token_type', 'expires_in', 'scope'), { token_type: 'Bearer', expires_in: 900, scope: 'posts:read' })
    const third = is(await refresh(app, second.refresh_token), 200)
    assert.deepEqual(third.scope.split(' ').sort(), ['posts:read', 'posts:write'])
    const separate = await giveAccess(ann, app, { scope: 'posts:read' })
    failsWith(await refresh(app, separate.refresh_token, { scope: 'posts:read posts:write' }), 'invalid_scope')
    // An old one ends all access of its approval, and of no other.
    failsWith(await refresh(app, first.refresh_token), 'invalid_grant')
    for (const { access_token } of [first, second, third]) await works(access_token, 401)
    failsWith(await refresh(app, third.refresh_token), 'invalid_grant')
    await works(separate.access_token)
    const both = await Promise.all([1, 2].map(() => refresh(app, separate.refresh_token)))
    assert.ok(both.filter(({ status }) => status === 200).length <= 1)
  })

  test('7.R11 each token is for one place, and a new password ends them', async () => {
    const ann = await person('author')
    const app = await register()
    const access = await giveAccess(ann, app)
    const { code } = await answer(ann, app)
    const content = claims(access.access_token)
    assert.equal(content.aud, RESOURCE)
    await works(access.access_token)
    await ask({ token: access.access_token }, 'GET /api/users/me', 401)
    await works(ann.token, 401)
    await works(sign(content))
    await works(sign({ ...content, exp: Math.floor(Date.now() / 1000) - 100 }), 401)
    await ask(ann, 'PATCH /api/users/me', 200, { password: 'a-new-password', current_password: PASSWORD })
    await works(access.access_token, 401)
    failsWith(await refresh(app, access.refresh_token), 'invalid_grant')
    failsWith(await redeem(app, code), 'invalid_grant')
  })

  test('7.R12 a person sees and removes the applications with access', async () => {
    const [ann, other] = [await person(), (await cast('member'))[0]]
    const [app, second] = [await register(), await register()]
    const list = () => ask(ann, 'GET /api/users/me/authorizations', 200)
    await ask(null, 'GET /api/users/me/authorizations', 401)
    assert.deepEqual(await list(), [])
    const tokens = [await giveAccess(ann, app, { scope: 'posts:write' }), await giveAccess(ann, app, { scope: 'posts:read' })]
    const kept = await giveAccess(ann, second, { scope: 'posts:read' })
    const theirs = await giveAccess(other, app)
    const items = await list()
    assert.deepEqual(items.map(({ created_at, ...item }) => ({ ...item, scopes: item.scopes.sort() })), [
      { client_id: app.client_id, name: app.name, scopes: ['posts:read', 'posts:write'] },
      { client_id: second.client_id, name: second.name, scopes: ['posts:read'] },
    ])
    assert.ok(items.every(({ created_at }) => Math.abs(new Date(created_at) - Date.now()) < 60_000))
    const { code } = await answer(ann, app)
    await ask(ann, `DELETE /api/users/me/authorizations/${app.client_id}`, 204)
    assert.deepEqual((await list()).map(({ client_id }) => client_id), [second.client_id])
    for (const { access_token, refresh_token } of tokens) {
      await works(access_token, 401)
      failsWith(await refresh(app, refresh_token), 'invalid_grant')
    }
    failsWith(await redeem(app, code), 'invalid_grant')
    for (const { access_token } of [kept, theirs]) await works(access_token)
  })
})

suite('the MCP server', () => {
  test('7.R1 9.R3 the tools give what the API gives', async () => {
    const [ann] = await cast('author')
    const { access_token } = await giveAccess(ann, await register())
    const response = await mcp(access_token, 'tools/list')
    assert.equal(response.headers.get('mcp-session-id'), null)
    const schemas = Object.fromEntries(is(response, 200).result.tools.map(({ name, inputSchema }) => [name, inputSchema]))
    const described = Object.entries(schemas).map(([name, { properties, required }]) => [name, Object.keys(properties).sort(), [...required].sort()])
    assert.deepEqual(described.sort(), [
      ['create_draft', ['body', 'tags', 'title'], ['body', 'title']],
      ['get_post', ['slug'], ['slug']],
      ['search_posts', ['page', 'query'], ['query']],
    ])
    const word = unique()
    for (let left = 21; left > 0; left--) await publish(ann, { title: word })
    const draft = await tool(access_token, 'create_draft', { title: word, body: '*Hi*', tags: ['API'] })
    assert.deepEqual(draft, await ask(ann, `GET ${at(draft.slug)}`, 200))
    assert.deepEqual(pick(draft, 'status', 'body', 'tags', 'author'), { status: 'draft', body: '*Hi*', tags: ['api'], author: pick(ann, 'id', 'name') })
    assert.deepEqual(await tool(access_token, 'get_post', { slug: draft.slug }), draft)
    assert.deepEqual((await tool(access_token, 'create_draft', { title: word, body: '' })).tags, [])
    // Published posts only, although the drafts are Ann's.
    for (const page of [undefined, 2]) {
      const found = await tool(access_token, 'search_posts', { query: word, page })
      assert.deepEqual(found, await ask(null, `GET /api/posts?q=${word}&page=${page ?? 1}`, 200))
      assert.deepEqual([found.total, found.items.length], [21, page ? 1 : 20])
    }
  })

  test('7.R2 the tools have the rights of the person at that moment', async () => {
    const [admin, editor, other] = await cast('admin', 'editor', 'author')
    const ann = await person('author')
    const { access_token } = await giveAccess(ann, await register())
    const theirs = await write(other)
    await tool(access_token, 'get_post', { slug: unique() }, 'not_found')
    await tool(access_token, 'get_post', { slug: theirs.slug }, 'not_found')
    await tool(access_token, 'create_draft', { title: ' ', body: '' }, 'validation_error')
    const role = (role) => ask(admin, `PATCH /api/users/${ann.id}`, 200, { role })
    await role('editor')
    assert.equal((await tool(access_token, 'get_post', { slug: theirs.slug })).id, theirs.id)
    await role('member')
    await tool(access_token, 'create_draft', { title: 'x', body: '' }, 'forbidden')
    const post = await publish(editor)
    assert.deepEqual(await tool(access_token, 'get_post', { slug: post.slug }), post)
  })

  test('7.R3 7.R4 what is refused without a token or its scope', async () => {
    const [ann] = await cast('author')
    const app = await register()
    for (const response of [await mcp(null, 'tools/list'), await mcp('x', 'tools/list'), await send(null, 'POST /mcp', {})]) {
      assert.equal(response.status, 401)
      const challenge = response.headers.get('www-authenticate')
      assert.match(challenge, /^Bearer /)
      assert.ok(challenge.includes(`resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`), challenge)
      assert.match(challenge, /scope="posts:read posts:write"/)
    }
    const { slug } = await publish(ann)
    const calls = { search_posts: { query: slug }, get_post: { slug }, create_draft: { title: 'x', body: '' } }
    for (const [scope, allowed] of [['posts:read', ['search_posts', 'get_post']], ['posts:write', ['create_draft']]]) {
      const { access_token } = await giveAccess(ann, app, { scope })
      for (const [name, args] of Object.entries(calls)) {
        if (allowed.includes(name)) {
          await tool(access_token, name, args)
          continue
        }
        const response = await mcp(access_token, 'tools/call', { name, arguments: args })
        assert.equal(response.status, 403)
        const challenge = response.headers.get('www-authenticate')
        assert.match(challenge, /^Bearer .*error="insufficient_scope"/)
        assert.ok(challenge.includes(`scope="${scope === 'posts:read' ? 'posts:write' : 'posts:read'}"`), challenge)
      }
    }
  })
})
