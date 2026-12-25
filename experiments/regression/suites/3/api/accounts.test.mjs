import { createHmac } from 'node:crypto'
import { test } from 'node:test'

import * as lib from '../lib.mjs'
import { png } from '../images.mjs'
import { access, register, works } from '../oauth.mjs'

const { BASE, PASSWORD, admin, all, assert, ids, invalid, ok, people, person } = lib
const { refused, send, signIn, together, unique } = lib

const ME = 'GET /api/users/me'
const newPerson = (change) => ({
  json: { email: `${unique()}@example.com`, name: 'Ann', password: PASSWORD, ...change },
})

together('spec 2: accounts', () => {
  test('2-R1, 9-R1 registration', async () => {
    const name = unique()
    const json = { email: `${name}@Example.COM`, name: '  Ann  ', password: PASSWORD }
    const { status, headers, body } = await send('POST /api/users', { json })
    assert.equal(status, 201)
    assert.ok(headers.get('location').endsWith(`/api/users/${body.id}`))
    const { id, created_at, ...rest } = body
    assert.deepEqual(rest, { email: `${name}@example.com`, name: 'Ann', role: 'member' })
    assert.ok(Date.parse(created_at))
    const email = json.email.toUpperCase()
    await refused(409, 'email_taken', 'POST /api/users', newPerson({ email }))
    await signIn({ email })
  })

  test('2-R1, 9-R2 the limits of names and passwords', async () => {
    for (const change of [{ password: '123456789' }, { name: '  ' }, { name: 'x'.repeat(81) }])
      await invalid('POST /api/users', newPerson(change))
    await ok(201, 'POST /api/users', newPerson({ password: '1234567890', name: 'x'.repeat(80) }))
  })

  test('2-R2 signing in', async () => {
    const [{ email }] = await people('member')
    const session = await ok(200, 'POST /api/sessions', { json: { email, password: PASSWORD } })
    const { access_token, ...rest } = session
    assert.deepEqual(rest, { token_type: 'Bearer', expires_in: 900 })
    const wrong = [
      { email, password: 'wrong-password' },
      { email: `${unique()}@example.com`, password: PASSWORD },
    ]
    const answers = await Promise.all(
      wrong.map((json) => refused(401, 'invalid_credentials', 'POST /api/sessions', { json })),
    )
    assert.deepEqual(answers[0].body, answers[1].body)
  })

  test('2-R3 the token', async () => {
    const [ann] = await people('member')
    const [head, payload] = ann.token
      .split('.')
      .map((part) => part && Buffer.from(part, 'base64url').toString())
      .slice(0, 2)
      .map((part) => JSON.parse(part))
    assert.equal(head.alg, 'HS256')
    assert.equal(payload.sub, String(ann.id))
    assert.deepEqual([payload.iss, payload.aud], [BASE, `${BASE}/api`])
    assert.equal(payload.exp - payload.iat, 900)

    const secret = process.env.JWT_SECRET || 'change-me-please-for-local-use-only'
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const sign = (change, key = secret) => {
      const text = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ ...payload, ...change })}`
      return `${text}.${createHmac('sha256', key).update(text).digest('base64url')}`
    }
    await ok(200, ME, { as: sign({}) })
    const now = Math.floor(Date.now() / 1000)
    const [, body, signature] = ann.token.split('.')
    const refusedTokens = {
      missing: undefined,
      expired: sign({ iat: now - 1000, exp: now - 100 }),
      'for another audience': sign({ aud: `${BASE}/mcp` }),
      'of another issuer': sign({ iss: 'https://example.com' }),
      'of another secret': sign({}, 'another secret that is long enough'),
      altered: `${part(head)}.${part({ ...payload, sub: '1' })}.${signature}`,
      unsigned: `${part({ alg: 'none', typ: 'JWT' })}.${body}.`,
    }
    for (const [name, as] of Object.entries(refusedTokens)) {
      const { headers } = await refused(401, 'unauthorized', ME, { as })
      assert.match(headers.get('www-authenticate'), /^Bearer/, name)
    }
  })

  test('2-R5 the own account and a new password', async () => {
    const ann = await person()
    const { token, ...account } = ann
    assert.deepEqual(await ok(200, ME, { as: ann }), account)
    const change = (as, json) => ['PATCH /api/users/me', { as, json }]
    assert.equal((await ok(200, ...change(ann, { name: ' Bea ' }))).name, 'Bea')
    const password = 'another-horse'
    await refused(403, 'wrong_password', ...change(ann, { password }))
    await refused(
      403,
      'wrong_password',
      ...change(ann, { password, current_password: 'wrong-password' }),
    )
    await invalid(...change(ann, { password: '123456789', current_password: PASSWORD }))

    const lastMoment = await signIn(ann)
    await ok(200, ...change(ann, { password, current_password: PASSWORD }))
    for (const as of [ann, lastMoment]) await refused(401, 'unauthorized', ME, { as })
    const json = { email: ann.email, password: PASSWORD }
    await refused(401, 'invalid_credentials', 'POST /api/sessions', { json })
    const as = await signIn({ email: ann.email, password })
    assert.equal((await ok(200, ME, { as })).name, 'Bea')
  })

  test('2-R6, 2-R7 roles', async () => {
    const [ann, bea] = [await person(), ...(await people('editor'))]
    const as = await admin()
    const listed = await all('/api/users', as)
    assert.deepEqual(ids(listed), ids(listed).toSorted((a, b) => a - b))
    const { token, ...account } = ann
    assert.deepEqual(listed.find(({ id }) => id === ann.id), account)
    for (const other of [ann, bea]) {
      await refused(403, 'forbidden', 'GET /api/users', { as: other })
      const json = { role: 'admin' }
      await refused(403, 'forbidden', `PATCH /api/users/${ann.id}`, { as: other, json })
    }
    const post = { as: ann, json: { title: 'Hi' } }
    await refused(403, 'forbidden', 'POST /api/posts', post)
    for (const role of ['author', 'editor'])
      assert.equal((await lib.setRole(ann, role)).role, role)
    await ok(201, 'POST /api/posts', post)
    await lib.setRole(ann, 'member')
    await refused(403, 'forbidden', 'POST /api/posts', post)
    for (const role of ['subscriber', 'king'])
      await invalid(`PATCH /api/users/${ann.id}`, { as, json: { role } })
  })

  test('9-R6 a removed account', async () => {
    const [ann, bea] = [await person('author'), ...(await people('editor'))]
    const as = await admin()
    const draft = await lib.write(ann, { title: 'Before' })
    const published = await lib.publish(ann)
    const beas = await lib.write(bea)
    const image = await ok(201, 'POST /api/media', lib.upload(ann, png(1, 1)))
    const said = await lib.comment(ann, published, { body: 'Mine' })
    await lib.edit(ann, draft, { title: 'After' })
    const client = await register()
    const { access_token, refresh_token } = await access(ann, client)
    await works(access_token)

    const removal = `DELETE /api/users/${ann.id}`
    await refused(403, 'forbidden', removal, { as: bea })
    await refused(409, 'own_account', `DELETE /api/users/${as.id}`, { as })
    await ok(204, removal, { as })

    await refused(401, 'unauthorized', ME, { as: ann })
    await works(access_token, 401)
    const form = { grant_type: 'refresh_token', client_id: client.client_id, refresh_token }
    await ok(400, 'POST /api/oauth/token', { form: new URLSearchParams(form) })
    const { id, name } = as
    for (const post of [draft, published])
      assert.deepEqual((await lib.read(as, post)).author, { id, name })
    assert.equal((await lib.read(as, beas)).author.id, bea.id)
    const media = await all('/api/media', as)
    assert.deepEqual(media.find((each) => each.id === image.id).author, { id, name })
    const [comment] = await all(`${lib.url(published)}/comments`)
    assert.deepEqual([comment.id, comment.body, comment.author], [said.id, 'Mine', null])
    const [revision] = await all(`${lib.url(draft)}/revisions`, as)
    assert.deepEqual([revision.title, revision.author], ['Before', null])
    assert.ok(!ids(await all('/api/users', as)).includes(ann.id))
    await ok(201, 'POST /api/users', newPerson({ email: ann.email }))
  })
})
