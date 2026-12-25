import { test } from 'node:test'

import * as lib from '../lib.mjs'
import * as oauth from '../oauth.mjs'

const { BASE, PASSWORD, admin, assert, ok, people, person, publish, read, refused } = lib
const { setRole, together, unique, write } = lib
const { BACK, BOTH, access, answer, fails, mcp, redeem, refresh, register } = oauth
const { result, toolFails, works } = oauth

const METADATA = `${BASE}/.well-known/oauth-protected-resource/mcp`

together('spec 7: applications and the MCP server', () => {
  test('7-R1 the tools', async () => {
    const [ann] = await people('author')
    const { access_token } = await access(ann, await register())
    const listed = await mcp(access_token, 'tools/list')
    assert.equal(listed.headers.get('mcp-session-id'), null)
    const inputs = Object.fromEntries(
      listed.body.result.tools.map(({ name, inputSchema }) => [
        name,
        [Object.keys(inputSchema.properties).sort(), inputSchema.required.toSorted()],
      ]),
    )
    assert.deepEqual(inputs, {
      search_posts: [['page', 'query'], ['query']],
      get_post: [['slug'], ['slug']],
      create_draft: [['body', 'tags', 'title'], ['body', 'title']],
    })

    const word = unique()
    for (let n = 0; n < 21; n++) await publish(ann, { title: word, tags: ['x'] })
    const own = await write(ann, { title: word })
    for (const page of [undefined, 2]) {
      const found = await result(access_token, 'search_posts', { query: word, page })
      assert.equal(found.total, 21)
      assert.deepEqual(found, await ok(200, `GET /api/posts?q=${word}&page=${page ?? 1}`))
    }
    const { etag, ...post } = own
    assert.deepEqual(await result(access_token, 'get_post', { slug: own.slug }), post)
    const args = { title: word, body: '*Hi*', tags: ['B', 'a'] }
    const draft = await result(access_token, 'create_draft', args)
    assert.deepEqual([draft.status, draft.body, draft.tags], ['draft', '*Hi*', ['a', 'b']])
    assert.equal(draft.author.id, ann.id)
    assert.deepEqual({ ...draft, etag: 0 }, { ...(await read(ann, draft)), etag: 0 })
    await result(access_token, 'create_draft', { title: word, body: '' })
  })

  test('7-R2 tools have the rights of the person at that moment', async () => {
    const [bea] = await people('author')
    const ann = await person('author')
    const { access_token } = await access(ann, await register())
    const theirs = await write(bea)
    const draft = { title: 'Hi', body: '' }
    await toolFails('not_found', access_token, 'get_post', { slug: `no-${unique()}` })
    await toolFails('not_found', access_token, 'get_post', { slug: theirs.slug })
    await toolFails('validation_error', access_token, 'create_draft', { title: ' ', body: '' })
    await setRole(ann, 'member')
    await toolFails('forbidden', access_token, 'create_draft', draft)
    await setRole(ann, 'editor')
    await result(access_token, 'create_draft', draft)
    assert.equal((await result(access_token, 'get_post', { slug: theirs.slug })).id, theirs.id)
    const { total } = await result(access_token, 'search_posts', { query: theirs.title })
    assert.equal(total, 0)
  })

  test('7-R3, 7-R5 what the site says of itself', async () => {
    const [ann] = await people('author')
    const kinds = { none: undefined, broken: 'x', 'of the site': ann }
    for (const [kind, as] of Object.entries(kinds)) {
      const { status, headers } = await mcp(as, 'tools/list')
      const challenge = headers.get('www-authenticate')
      assert.equal(status, 401, kind)
      assert.match(challenge, /^Bearer /)
      assert.ok(challenge.includes(`resource_metadata="${METADATA}"`), challenge)
      assert.match(challenge, /scope="[^"]*posts:read/)
    }
    const resource = await ok(200, 'GET /.well-known/oauth-protected-resource/mcp')
    assert.equal(resource.resource, `${BASE}/mcp`)
    assert.deepEqual(resource.authorization_servers, [BASE])
    assert.deepEqual(resource.scopes_supported, ['posts:read', 'posts:write'])
    const server = await ok(200, 'GET /.well-known/oauth-authorization-server')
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
    for (const [name, value] of Object.entries(expected)) assert.deepEqual(server[name], value)
  })

  test('7-R4 scopes', async () => {
    const [ann] = await people('author')
    const client = await register()
    const [post, title] = [await publish(ann), unique()]
    const calls = [
      ['posts:read', 'search_posts', { query: title }],
      ['posts:read', 'get_post', { slug: post.slug }],
      ['posts:write', 'create_draft', { title, body: '' }],
    ]
    for (const scope of ['posts:read', 'posts:write']) {
      const { access_token } = await access(ann, client, scope)
      for (const [needed, name, args] of calls) {
        if (needed === scope) {
          await result(access_token, name, args)
          continue
        }
        const params = { name, arguments: args }
        const { status, headers } = await mcp(access_token, 'tools/call', params)
        assert.equal(status, 403)
        const challenge = headers.get('www-authenticate')
        assert.match(challenge, /error="insufficient_scope"/)
        assert.ok(challenge.includes(`scope="${needed}"`), challenge)
      }
    }
    // One draft: the token that may only read has made none.
    assert.equal((await ok(200, `GET /api/posts?status=draft&q=${title}`, { as: ann })).total, 1)
  })

  test('7-R6 registering applications', async () => {
    const [ann, editor] = await people('author', 'editor')
    const as = await admin()
    const uris = ['https://example.com/a?b=c', 'http://127.0.0.1:1234/x', 'http://localhost/y']
    const client = await register('My helper', [...uris, BACK])
    const { client_id, ...rest } = client
    assert.ok(client_id)
    assert.deepEqual(rest, { name: 'My helper', redirect_uris: [...uris, BACK] })
    const list = await ok(200, 'GET /api/oauth/clients', { as })
    assert.deepEqual(list.find((each) => each.client_id === client_id), client)
    for (const uri of ['http://example.com/', 'https://example.com/#a', 'ftp://localhost/', 'x']) {
      const json = { name: 'x', redirect_uris: [uri] }
      await lib.invalid('POST /api/oauth/clients', { as, json })
    }
    const lines = ['GET /api/oauth/clients', 'POST /api/oauth/clients']
    for (const line of [...lines, `DELETE /api/oauth/clients/${client_id}`])
      await refused(403, 'forbidden', line, {
        as: editor,
        json: line.startsWith('POST') ? { name: 'x', redirect_uris: uris } : undefined,
      })

    const tokens = await access(ann, client)
    await works(tokens.access_token)
    await ok(204, `DELETE /api/oauth/clients/${client_id}`, { as })
    await works(tokens.access_token, 401)
    assert.equal((await refresh(client, tokens.refresh_token)).status, 400)
    const left = await ok(200, 'GET /api/oauth/clients', { as })
    assert.ok(left.every((each) => each.client_id !== client_id))
  })

  test('7-R7, 7-R8 the answer to an application', async () => {
    const [ann] = await people('member')
    const client = await register()
    const { code, ...rest } = await answer(ann, client)
    assert.ok(code)
    assert.deepEqual(rest, { state: 'a state', iss: BASE })
    const errors = {
      access_denied: [{ approve: false }],
      invalid_request: [{ code_challenge: undefined }, { code_challenge_method: 'plain' }],
      invalid_scope: [{ scope: 'posts:all' }, { scope: undefined }],
      invalid_target: [{ resource: `${BASE}/api` }],
      unsupported_response_type: [{ response_type: 'token' }],
    }
    for (const [error, changes] of Object.entries(errors))
      for (const change of changes)
        assert.deepEqual(await answer(ann, client, change), { error, ...rest })

    const ask = (change, as = ann) => [
      'POST /api/oauth/authorizations',
      { as, json: { ...oauth.request(client), approve: true, ...change } },
    ]
    await refused(400, 'invalid_client', ...ask({ client_id: 'nobody' }))
    const others = [`${BACK}/`, BACK.replace('?from=site', ''), 'https://evil.example/']
    for (const redirect_uri of others)
      await refused(400, 'invalid_redirect_uri', ...ask({ redirect_uri }))
    await refused(401, 'unauthorized', ...ask({}, null))
  })

  test('7-R9 a code gives tokens, once', async () => {
    const [ann] = await people('member')
    const [client, other] = [await register(), await register()]
    const newCode = async () => (await answer(ann, client)).code
    const code = await newCode()
    const { status, headers, body } = await redeem(client, code)
    assert.equal(status, 200)
    assert.match(headers.get('cache-control'), /no-store/)
    const { access_token, refresh_token, ...rest } = body
    assert.deepEqual(rest, { token_type: 'Bearer', expires_in: 900, scope: BOTH })
    const claims = JSON.parse(Buffer.from(access_token.split('.')[1], 'base64url'))
    assert.equal(claims.aud, `${BASE}/mcp`)
    assert.ok(Math.abs(claims.exp - Date.now() / 1000 - 900) < 30)
    await works(access_token)
    await fails('invalid_grant', redeem(client, code))
    await works(access_token, 401)
    await fails('invalid_grant', refresh(client, refresh_token))

    await fails('invalid_grant', redeem(client, await newCode(), { code_verifier: 'x'.repeat(43) }))
    await fails('invalid_grant', redeem(client, await newCode(), { redirect_uri: `${BACK}/` }))
    await fails('invalid_grant', redeem(other, await newCode()))
    await fails('invalid_client', redeem({ client_id: 'nobody' }, await newCode()))
    await fails('unsupported_grant_type', oauth.token({ grant_type: 'password' }))
    await fails('invalid_request', oauth.token({}))
  })

  test('7-R10 refresh tokens', async () => {
    const [ann] = await people('member')
    const client = await register()
    const first = await access(ann, client)
    const second = (await refresh(client, first.refresh_token, { scope: 'posts:read' })).body
    assert.equal(second.scope, 'posts:read')
    await works(second.access_token)
    const third = (await refresh(client, second.refresh_token)).body
    assert.equal(third.scope, BOTH)
    await fails('invalid_grant', refresh(client, first.refresh_token))
    for (const { access_token } of [first, second, third]) await works(access_token, 401)
    await fails('invalid_grant', refresh(client, third.refresh_token))

    const reader = await access(ann, client, 'posts:read')
    await fails('invalid_scope', refresh(client, reader.refresh_token, { scope: BOTH }))
    const { refresh_token } = await access(ann, client)
    const race = await Promise.all([1, 2, 3].map(() => refresh(client, refresh_token)))
    assert.ok(race.filter(({ status }) => status === 200).length <= 1)
  })

  test('7-R11 tokens are for one place, and end with the password', async () => {
    const ann = await person('author')
    const client = await register()
    const { access_token, refresh_token } = await access(ann, client)
    await refused(401, 'unauthorized', 'GET /api/users/me', { as: access_token })
    await works(ann, 401)
    await works(access_token)
    const json = { password: 'another-horse', current_password: PASSWORD }
    await ok(200, 'PATCH /api/users/me', { as: ann, json })
    await works(access_token, 401)
    await fails('invalid_grant', refresh(client, refresh_token))
  })

  test('7-R12 the applications of a person', async () => {
    const ann = await person()
    const [client, other] = [await register('One'), await register('Two')]
    const list = () => ok(200, 'GET /api/users/me/authorizations', { as: ann })
    assert.deepEqual(await list(), [])
    const read = await access(ann, client, 'posts:read')
    const write = await access(ann, client, 'posts:write')
    const kept = await access(ann, other, 'posts:read')
    const { code } = await answer(ann, client)
    const listed = await list()
    assert.ok(listed.every(({ created_at }) => Date.parse(created_at)))
    assert.deepEqual(
      listed.map(({ client_id, name, scopes }) => [client_id, name, scopes.toSorted()]).sort(),
      [
        [client.client_id, 'One', ['posts:read', 'posts:write']],
        [other.client_id, 'Two', ['posts:read']],
      ].sort(),
    )
    await ok(204, `DELETE /api/users/me/authorizations/${client.client_id}`, { as: ann })
    for (const { access_token, refresh_token } of [read, write]) {
      await works(access_token, 401)
      await fails('invalid_grant', refresh(client, refresh_token))
    }
    await fails('invalid_grant', redeem(client, code))
    await works(kept.access_token)
    assert.deepEqual((await list()).map(({ name }) => name), ['Two'])
  })
})
