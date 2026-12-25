// What the tests share: requests as a person, and the data they need.
import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'

const { env } = process
export const BASE = env.BASE
export const PASSWORD = 'correct horse'
export const ADMIN = {
  email: env.ADMIN_EMAIL || 'admin@example.com',
  password: env.ADMIN_PASSWORD || 'change-me-please',
}

/** A word that no other test has. */
export const word = () => 'z' + randomBytes(6).toString('hex')
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
/** The time in so many seconds, without a fraction. */
export const soon = (seconds) =>
  new Date(Math.ceil(Date.now() / 1000 + seconds) * 1000).toISOString().replace('.000', '')
export const until = (time) => sleep(Date.parse(time) - Date.now() + 300)

export async function request(method, path, { token, json, body, headers = {} } = {}) {
  headers = { ...headers }
  if (token) headers.Authorization = `Bearer ${token}`
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(new URL(path, BASE), {
    method,
    headers,
    body: json === undefined ? body : JSON.stringify(json),
    redirect: 'manual',
  })
  const data = Buffer.from(await response.arrayBuffer())
  const type = response.headers.get('content-type') ?? ''
  return {
    status: response.status,
    headers: response.headers,
    etag: response.headers.get('etag'),
    data,
    body: /json/.test(type) && data.length ? JSON.parse(data) : undefined,
    what: `${method} ${path}: ${data.subarray(0, 300)}`,
  }
}

/** Checks the status, or an error by its status and code, and gives the body. */
export function is(response, status, code) {
  assert.equal(response.status, status, response.what)
  if (status >= 400) {
    assert.match(response.headers.get('content-type'), /^application\/problem\+json/)
    assert.equal(response.body.status, status)
    assert.ok(response.body.title)
    assert.match(response.body.code, /^[a-z_]+$/)
    if (status === 422 && !code) code = 'validation_error'
  }
  if (code) assert.equal(response.body.code, code, response.what)
  return response.body
}

/** Requests to the API with one token, or none. */
export const as = (token) => ({
  token,
  get: (path, headers) => request('GET', `/api${path}`, { token, headers }),
  post: (path, json, headers) => request('POST', `/api${path}`, { token, json, headers }),
  patch: (path, json, etag) =>
    request('PATCH', `/api${path}`, { token, json, headers: etag ? { 'If-Match': etag } : {} }),
  delete: (path, etag) =>
    request('DELETE', `/api${path}`, { token, headers: etag ? { 'If-Match': etag } : {} }),
  upload(file, alt, name = 'holiday.png', type = 'image/png') {
    const body = new FormData()
    body.set('file', new File([file], name, { type }))
    if (alt !== undefined) body.set('alt', alt)
    return request('POST', '/api/media', { token, body })
  },
})
export const visitor = as()

export async function signIn(email, password = PASSWORD) {
  return as(is(await visitor.post('/sessions', { email, password }), 200).access_token)
}

let first
/** The first admin. */
export const admin = () => (first ??= signIn(ADMIN.email, ADMIN.password))

/** A new person with this role. */
export async function person(role = 'member') {
  const name = `N${word()}`
  const email = `${name.toLowerCase()}@example.com`
  const { id } = is(await visitor.post('/users', { email, name, password: PASSWORD }), 201)
  if (role !== 'member') is(await (await admin()).patch(`/users/${id}`, { role }), 200)
  return { ...(await signIn(email)), id, name, email }
}
const shared = {}
/** New people with these roles. For "any editor" it is one for the whole file, because hashing the
 * passwords is what takes the time: for a test that only needs somebody with the role. */
export const people = (...roles) =>
  Promise.all(
    roles.map((role) => {
      const [any, kind] = role.split(' ')
      return kind ? (shared[kind] ??= person(kind)) : person(any)
    }),
  )

/** Every item of a list. */
export async function all(who, path) {
  const items = []
  for (let page = 1, total = 1; (page - 1) * 100 < total; page++) {
    const part = is(await who.get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`), 200)
    assert.deepEqual([part.page, part.per_page], [page, 100])
    items.push(...part.items)
    total = part.total
  }
  return items
}

/** A new post of a person, with its ETag. */
export async function write(writer, fields = {}) {
  const response = await writer.post('/posts', { title: `T${word()}`, ...fields })
  return { ...is(response, 201), etag: response.etag }
}
export const publish = (writer, fields) => write(writer, { ...fields, status: 'published' })
/** Changes a post, whatever its version. */
export async function change(editor, slug, fields) {
  const { etag } = await editor.get(`/posts/${encodeURIComponent(slug)}`)
  const response = await editor.patch(`/posts/${encodeURIComponent(slug)}`, fields, etag)
  return { ...is(response, 200), etag: response.etag }
}

/** A picture in black, one bit for each pixel. */
export function png(width, height) {
  const chunk = (type, data) => {
    const part = Buffer.concat([Buffer.from(type), data])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(part))
    return Buffer.concat([size, part, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width)
  head.writeUInt32BE(height, 4)
  head[8] = 1
  const pixels = deflateSync(Buffer.alloc((Math.ceil(width / 8) + 1) * height))
  const start = Buffer.from('89504e470d0a1a0a', 'hex')
  const parts = [chunk('IHDR', head), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]
  return Buffer.concat([start, ...parts])
}

const base64 = (data) => Buffer.from(data).toString('base64url')
export const claimsOf = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
/** A token signed as the site does it. */
export function forge(claims, { alg = 'HS256', secret } = {}) {
  const key = secret ?? (env.JWT_SECRET || 'change-me-please-for-local-use-only')
  const text = `${base64(JSON.stringify({ alg, typ: 'JWT' }))}.${base64(JSON.stringify(claims))}`
  const sign = () => createHmac('sha256', key).update(text).digest('base64url')
  return `${text}.${alg === 'none' ? '' : sign()}`
}

// Applications, for OAuth and MCP.
export const REDIRECT = 'http://127.0.0.1:7777/callback'
export const VERIFIER = 'v'.repeat(50)
export const BOTH = 'posts:read posts:write'

export async function application(name = `App ${word()}`) {
  const json = { name, redirect_uris: [REDIRECT, 'https://app.example.com/cb'] }
  return is(await (await admin()).post('/oauth/clients', json), 201)
}
export const asking = (client_id, scope = BOTH) => ({
  response_type: 'code',
  client_id,
  redirect_uri: REDIRECT,
  scope,
  state: 'st&te 1',
  code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
  code_challenge_method: 'S256',
  resource: `${BASE}/mcp`,
})
/** The values in the address that the person is sent back to. */
export async function answer(someone, fields) {
  const { redirect_to } = is(await someone.post('/oauth/authorizations', fields), 200)
  assert.ok(redirect_to.startsWith(`${fields.redirect_uri}?`), redirect_to)
  return Object.fromEntries(new URL(redirect_to).searchParams)
}
export const code = async (someone, client_id, scope) =>
  (await answer(someone, { ...asking(client_id, scope), approve: true })).code
export const tokens = (fields) =>
  request('POST', '/api/oauth/token', { body: new URLSearchParams(fields) })
export const redeem = (client_id, code, fields) =>
  tokens({
    grant_type: 'authorization_code',
    client_id,
    code,
    redirect_uri: REDIRECT,
    code_verifier: VERIFIER,
    ...fields,
  })
export const refresh = (client_id, refresh_token, fields) =>
  tokens({ grant_type: 'refresh_token', client_id, refresh_token, ...fields })
/** The tokens of an application that a person gave access. */
export async function access(someone, client_id, scope) {
  const response = await redeem(client_id, await code(someone, client_id, scope))
  assert.equal(response.status, 200, response.what)
  return response.body
}

export function mcp(token, method, params = {}) {
  const version = '2026-07-28'
  const _meta = {
    'io.modelcontextprotocol/protocolVersion': version,
    'io.modelcontextprotocol/clientCapabilities': {},
  }
  const headers = {
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': version,
    'Mcp-Method': method,
  }
  if (params.name) headers['Mcp-Name'] = params.name
  const json = { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta } }
  return request('POST', '/mcp', { token, json, headers })
}
export const tool = (token, name, args) => mcp(token, 'tools/call', { name, arguments: args })
/** The result of a tool, or the text of its error. */
export async function use(token, name, args) {
  const response = await tool(token, name, args)
  assert.equal(response.status, 200, response.what)
  // Streamable HTTP lets a server answer with JSON or with events.
  const event = /^data: ?(\{.*)$/m.exec(response.data)
  const { result } = response.body ?? JSON.parse(event[1])
  return result.isError ? result.content.map(({ text }) => text).join() : result.structuredContent
}
