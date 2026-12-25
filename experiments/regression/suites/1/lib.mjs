// What the tests share: requests, people, and posts. Everything has a name of its own, so that all
// tests can run at the same time against one site.
import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { describe } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'

export const BASE = process.env.BASE.replace(/\/$/, '')
const JWT_SECRET = process.env.JWT_SECRET || 'change-me-please-for-local-use-only'
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com'
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me-please'
export const PASSWORD = 'horse-1234' // The shortest that is allowed.

export const suite = (name, tests) => describe(name, { concurrency: 8 }, tests)
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
export const unique = (name = 'x') => `${name}${randomBytes(5).toString('hex')}`
export const pick = (from, ...keys) => Object.fromEntries(keys.map((key) => [key, from[key]]))

/** Sends 'GET /path' as a person, or as a visitor (null). */
export async function send(who, request, body, headers = {}) {
  const [method, path] = request.split(' ')
  const isJson = body !== undefined && !(body instanceof FormData || body instanceof URLSearchParams)
  const response = await fetch(new URL(path, BASE), {
    method,
    redirect: 'manual',
    headers: {
      ...(who && { Authorization: `Bearer ${who.token}` }),
      ...(isJson && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: isJson ? JSON.stringify(body) : body,
  })
  const text = await response.text()
  const type = response.headers.get('content-type') ?? ''
  return { status: response.status, headers: response.headers, type, text, body: text && /json/.test(type) ? JSON.parse(text) : text }
}

const CODES = { 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 412: 'outdated', 422: 'validation_error', 428: 'precondition_required' }

/** Checks the status, and of an error the form that all have (1.R7). Gives the body. */
export function is(response, status, code = CODES[status]) {
  assert.equal(response.status, status, `${response.status} instead of ${status}: ${response.text.slice(0, 300)}`)
  if (status >= 400) {
    assert.match(response.type, /^application\/problem\+json/)
    assert.equal(response.body.status, status)
    assert.equal(typeof response.body.title, 'string')
    assert.equal(response.body.code, code)
    if (status === 401) assert.match(response.headers.get('www-authenticate') ?? (code === 'unauthorized' ? '' : 'Bearer'), /^Bearer/)
  }
  return response.body
}

/** Sends, checks the status ('409 slug_taken' names the code too), and gives the body. */
export async function ask(who, request, status, body, headers) {
  const [number, code] = String(status).split(' ')
  return is(await send(who, request, body, headers), Number(number), code)
}

/** That the input is refused because of this field. */
export async function refuses(who, request, body, field) {
  const problem = await ask(who, request, 422, body)
  for (const error of problem.errors) assert.deepEqual(Object.keys(error).sort(), ['field', 'message'])
  assert.ok(problem.errors.some((error) => error.field.startsWith(field)), `${field}: ${JSON.stringify(problem)}`)
}

export async function signIn(email, password = PASSWORD) {
  return (await ask(null, 'POST /api/sessions', 200, { email, password })).access_token
}

let first
/** The first admin. No test changes them, except those that run before all others. */
export const admin = () =>
  (first ??= (async () => {
    const who = { token: await signIn(ADMIN_EMAIL, ADMIN_PASSWORD), email: ADMIN_EMAIL }
    return { ...who, ...(await ask(who, 'GET /api/users/me', 200)) }
  })())

/** Someone new, who is signed in. */
export async function person(role = 'member') {
  const email = `${unique()}@example.com`
  const account = await ask(null, 'POST /api/users', 201, { email, name: unique('Ann '), password: PASSWORD })
  if (role !== 'member') await ask(await admin(), `PATCH /api/users/${account.id}`, 200, { role })
  return { ...account, role, token: await signIn(email) }
}
export const people = (...roles) => Promise.all(roles.map(person))

const shared = {}
/** The same people for all tests of a file, because the hash of a password takes a while: one of each
 * role, and with a number, as in 'author2', one more. */
export const cast = (...names) =>
  Promise.all(names.map((name) => (name === 'admin' ? admin() : (shared[name] ??= person(name.replace(/\d/, ''))))))

export const at = (slug) => `/api/posts/${encodeURIComponent(slug)}`
export const write = (who, fields = {}, status = 201) =>
  ask(who, 'POST /api/posts', status, { title: unique('Post '), ...fields })
export const publish = (who, fields) => write(who, { status: 'published', ...fields })

export async function etag(who, slug) {
  const response = await send(who, `GET ${at(slug)}`)
  is(response, 200)
  return response.headers.get('etag')
}

/** Changes or deletes the version of a post that is current now. */
export const change = async (who, slug, fields, status = 200, reader = who) =>
  ask(who, `PATCH ${at(slug)}`, status, fields, { 'If-Match': await etag(reader, slug) })
export const remove = async (who, slug, status = 204, reader = who) =>
  ask(who, `DELETE ${at(slug)}`, status, undefined, { 'If-Match': await etag(reader, slug) })

export const slugs = (page) => page.items.map(({ slug }) => slug)
export const ids = (page) => page.items.map(({ id }) => id)

// JSON Web Tokens
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
export const claims = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
export const header = (token) => JSON.parse(Buffer.from(token.split('.')[0], 'base64url'))
export function sign(content, secret = JWT_SECRET) {
  const text = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(content)}`
  return `${text}.${createHmac('sha256', secret).update(text).digest('base64url')}`
}
export const unsigned = (content) => `${encode({ alg: 'none', typ: 'JWT' })}.${encode(content)}.`

// Applications
export const BACK = 'http://127.0.0.1:9/back?a=1'
export const RESOURCE = `${BASE}/mcp`
const VERIFIER = 'a-verifier-that-has-more-than-43-characters-in-it'

export const register = async (fields = {}) =>
  ask(await admin(), 'POST /api/oauth/clients', 201, { name: unique('App '), redirect_uris: [BACK], ...fields })

/** What an application asks for, in the address of /oauth/authorize. */
export const wish = (client, fields = {}) => ({
  response_type: 'code',
  client_id: client.client_id,
  redirect_uri: BACK,
  scope: 'posts:read posts:write',
  state: 'the state',
  code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
  code_challenge_method: 'S256',
  resource: RESOURCE,
  ...fields,
})

/** The values that go back to the application when a person answers. */
export async function answer(who, client, fields = {}) {
  const { redirect_to } = await ask(who, 'POST /api/oauth/authorizations', 200, { ...wish(client), approve: true, ...fields })
  const url = new URL(redirect_to)
  assert.equal(url.origin + url.pathname, 'http://127.0.0.1:9/back')
  const values = Object.fromEntries(url.searchParams)
  assert.equal(values.a, '1')
  delete values.a
  return values
}

export const exchange = (fields) => send(null, 'POST /api/oauth/token', new URLSearchParams(JSON.parse(JSON.stringify(fields))))
export const redeem = (client, code, fields = {}) =>
  exchange({ grant_type: 'authorization_code', client_id: client.client_id, code, redirect_uri: BACK, code_verifier: VERIFIER, ...fields })
export const refresh = (client, refresh_token, fields = {}) =>
  exchange({ grant_type: 'refresh_token', client_id: client.client_id, refresh_token, ...fields })

export function failsWith(response, error) {
  assert.deepEqual([response.status, response.body.error], [400, error])
  assert.match(response.type, /^application\/json/)
}

/** The tokens of an application that a person gave access. */
export async function giveAccess(who, client, fields) {
  const response = await redeem(client, (await answer(who, client, fields)).code)
  return is(response, 200)
}

export function mcp(token, method, params = {}) {
  const version = '2026-07-28'
  const _meta = { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': {} }
  return send(token && { token }, 'POST /mcp', { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta } }, {
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': version,
    'Mcp-Method': method,
    ...(params.name && { 'Mcp-Name': params.name }),
  })
}

/** The result of a tool; a code when it has to fail. */
export async function tool(token, name, args, code) {
  const { result } = is(await mcp(token, 'tools/call', { name, arguments: args }), 200)
  if (!code) {
    assert.ok(!result.isError, JSON.stringify(result))
    return result.structuredContent
  }
  assert.equal(result.isError, true)
  assert.match(result.content[0].text, new RegExp(`\\b${code}\\b`))
}

// Images
const chunk = (type, data) => {
  const content = Buffer.concat([Buffer.from(type), data])
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  sum.writeUInt32BE(crc32(content))
  return Buffer.concat([length, content, sum])
}
/** A black PNG of this size. */
export function png(width = 60, height = 40) {
  const size = Buffer.alloc(13)
  size.writeUInt32BE(width)
  size.writeUInt32BE(height, 4)
  size[8] = 1 // One bit for each pixel.
  const rows = deflateSync(Buffer.alloc((Math.ceil(width / 8) + 1) * height))
  const start = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([start, chunk('IHDR', size), chunk('IDAT', rows), chunk('IEND', Buffer.alloc(0))])
}

/** 60 x 40, red on the left, with EXIF data that turns red to the top and names a "secret" place. */
export const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/4QBARXhpZgAATU0AKgAAAAgAAgEOAAIAAAARAAAAJgESAAMAAAABAAYAAAAAAABTb21ld2hlcmUgc2VjcmV0AAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAoADwDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAMF/8QAGRABAAIDAAAAAAAAAAAAAAAAAAIENIGx/8QAGAEAAwEBAAAAAAAAAAAAAAAAAAQHBgX/xAAbEQEAAQUBAAAAAAAAAAAAAAAAAQMENHGxcv/aAAwDAQACEQMRAD8AxQHLbwRt409dWRt409dNWWTT9R0td49TU8ZoCjMEAANgBL1GEbeNPXVkbeNPXTVlk0/UdLXePU1PGaAozBAADYAS9RhG3jT10DVlk0/UdLXePU1PGaAozBAAD//Z', 'base64')
export const WEBP = Buffer.from('UklGRioAAABXRUJQVlA4TB0AAAAvO8AJAA8Q87//8x8OCLONanb+VFO4Z0T/oxr8BgA=', 'base64')
/** Three frames of 1 x 1. */
export const GIF = Buffer.concat([
  Buffer.from('GIF89a\x01\0\x01\0\x80\0\0\0\0\0\xff\xff\xff', 'latin1'),
  ...[0, 1, 0].map((color) => Buffer.from(`\x21\xf9\x04\x04\x0a\0\0\0,\0\0\0\0\x01\0\x01\0\0\x02\x02${color ? 'L' : 'D'}\x01\0`, 'latin1')),
  Buffer.from(';'),
])

export function upload(who, data = png(), alt, name = 'holiday.png', type = 'image/png') {
  const form = new FormData()
  form.set('file', new Blob([data], { type }), name)
  if (alt !== undefined) form.set('alt', alt)
  return send(who, 'POST /api/media', form)
}
export const image = async (who, ...rest) => is(await upload(who, ...rest), 201)
