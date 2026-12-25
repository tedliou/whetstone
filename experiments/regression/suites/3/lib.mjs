// Steps that several tests take. Everything goes over HTTP, as any client of the site does it.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { describe } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

export { assert, sleep }
export const BASE = process.env.BASE
export const PASSWORD = 'correct-horse-42'
const ADMIN = {
  email: process.env.ADMIN_EMAIL || 'admin@example.com',
  password: process.env.ADMIN_PASSWORD || 'change-me-please',
}

/** The tests of a file run at the same time, because each has its own data. */
export const together = (name, tests) => describe(name, { concurrency: 8 }, tests)

/** A word that nothing else on the site has, of consonants, so that no other word is in it. */
export const unique = () =>
  'w' + Array.from(randomBytes(12), (byte) => 'bcdfghjklmnpqrst'[byte % 16]).join('')

/** Sends "METHOD /path". `as` is a person, or a token. */
export async function send(line, { as, json, form, ifMatch, headers = {} } = {}) {
  const [method, path] = line.split(' ')
  headers = { ...headers }
  if (as) headers.Authorization = `Bearer ${as.token ?? as}`
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  if (ifMatch) headers['If-Match'] = ifMatch
  const body = json === undefined ? form : JSON.stringify(json)
  const response = await fetch(BASE + path, { method, headers, body, redirect: 'manual' })
  const text = await response.text()
  assert.ok(!text.includes(PASSWORD) && !text.includes('$argon2'), `${line} shows a password`)
  const type = response.headers.get('content-type') ?? ''
  return {
    status: response.status,
    headers: response.headers,
    type,
    body: type.includes('json') && text ? JSON.parse(text) : text,
  }
}

/** The body of an answer that has this status. */
export async function ok(status, line, options) {
  const { status: got, body } = await send(line, options)
  assert.equal(got, status, `${line}: ${JSON.stringify(body).slice(0, 500)}`)
  return body
}

/** Checks that the answer is this problem. */
export async function refused(status, code, line, options) {
  const answer = await send(line, options)
  const note = `${line} ${JSON.stringify(options?.json ?? '').slice(0, 200)}`
  assert.deepEqual([answer.status, answer.body.code], [status, code], note)
  assert.match(answer.type, /^application\/problem\+json/)
  assert.equal(answer.body.status, status)
  assert.ok(answer.body.title)
  return answer
}
export const invalid = (line, options) => refused(422, 'validation_error', line, options)

export async function signIn({ email, password = PASSWORD }) {
  return (await ok(200, 'POST /api/sessions', { json: { email, password } })).access_token
}

let firstAdmin
export const admin = () =>
  (firstAdmin ??= signIn(ADMIN).then(async (token) => ({
    ...ADMIN,
    ...(await ok(200, 'GET /api/users/me', { as: token })),
    token,
  })))

/** Someone new, who is signed in. Only for a test that needs them for itself, because the site
    takes its time for every password. */
export async function person(role = 'member', name = `Ann ${unique()}`) {
  const email = `${unique()}@example.com`
  const account = await ok(201, 'POST /api/users', { json: { email, name, password: PASSWORD } })
  if (role !== 'member') await setRole(account, role)
  return { ...account, role, token: await signIn({ email }) }
}
const shared = {}
/** Different people with these roles. The tests of a file share them, so a test may count neither
    their posts nor their comments, and changes nothing of their accounts. */
export const people = (...roles) =>
  Promise.all(
    roles.map((role, n) => {
      const before = roles.slice(0, n).filter((other) => other === role).length
      return (shared[role + before] ??= person(role))
    }),
  )
export const setRole = async ({ id }, role) =>
  ok(200, `PATCH /api/users/${id}`, { as: await admin(), json: { role } })

export const url = (post) => `/api/posts/${encodeURIComponent(post.slug ?? post)}`

/** A post, with its ETag in `etag`. */
export async function write(as, post = {}) {
  const answer = await send('POST /api/posts', { as, json: { title: unique(), ...post } })
  assert.equal(answer.status, 201, JSON.stringify(answer.body))
  return { ...answer.body, etag: answer.headers.get('etag') }
}
export const publish = (as, post) => write(as, { status: 'published', ...post })
export async function read(as, post) {
  const answer = await send(`GET ${url(post)}`, { as })
  assert.equal(answer.status, 200, JSON.stringify(answer.body))
  return { ...answer.body, etag: answer.headers.get('etag') }
}
/** Changes the version of the post that is given. */
export async function edit(as, post, change) {
  const answer = await send(`PATCH ${url(post)}`, { as, json: change, ifMatch: post.etag })
  assert.equal(answer.status, 200, JSON.stringify(answer.body))
  return { ...answer.body, etag: answer.headers.get('etag') }
}
export const remove = (as, post) => ok(204, `DELETE ${url(post)}`, { as, ifMatch: post.etag })

/** Every item of a paged list. One comes again when others were added meanwhile. */
export async function all(path, as) {
  const items = []
  for (let page = 1; ; page++) {
    const line = `GET ${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`
    const list = await ok(200, line, { as })
    items.push(...list.items.filter(({ id }) => !items.some((item) => item.id === id)))
    if (page * 100 >= list.total) return items
  }
}
export const titles = async (path, as) => (await all(path, as)).map(({ title }) => title)
export const ids = (items) => items.map(({ id }) => id)

export const comment = (as, post, json = {}) =>
  ok(201, `POST ${url(post)}/comments`, { as, json: { body: 'Hello', ...json } })
export const moderate = (as, { id }, status) =>
  ok(200, `PATCH /api/comments/${id}`, { as, json: { status } })

export function upload(as, data, { alt, name = 'secret-name.png', type = 'image/png' } = {}) {
  const form = new FormData()
  form.set('file', new Blob([data], { type }), name)
  if (alt !== undefined) form.set('alt', alt)
  return { as, form }
}

/** Seconds from now, as the API takes a time. */
export const inSeconds = (seconds) => new Date(Date.now() + seconds * 1000).toISOString()
export const sameTime = (a, b) => assert.equal(Date.parse(a), Date.parse(b), `${a} and ${b}`)

/** Waits until the check holds, for at most fifteen seconds. */
export async function eventually(check) {
  for (const end = Date.now() + 15_000; ; await sleep(200)) {
    try {
      return await check()
    } catch (error) {
      if (Date.now() > end) throw error
    }
  }
}
