// An application that asks people for access, and uses the MCP server with it.
import { createHash, randomBytes } from 'node:crypto'

import { BASE, admin, assert, ok, send } from './lib.mjs'

export const BACK = 'http://127.0.0.1:8099/back?from=site'
export const VERIFIER = randomBytes(32).toString('base64url')
export const BOTH = 'posts:read posts:write'

export const register = async (name = 'Helper', redirect_uris = [BACK]) =>
  ok(201, 'POST /api/oauth/clients', { as: await admin(), json: { name, redirect_uris } })

export const request = ({ client_id }) => ({
  response_type: 'code',
  client_id,
  redirect_uri: BACK,
  scope: BOTH,
  state: 'a state',
  code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
  code_challenge_method: 'S256',
  resource: `${BASE}/mcp`,
})

/** The answer of the person, as the values that the application gets in the address. */
export async function answer(as, client, change = {}) {
  const json = { ...request(client), approve: true, ...change }
  const { redirect_to } = await ok(200, 'POST /api/oauth/authorizations', { as, json })
  assert.ok(redirect_to.startsWith(BACK + '&'), redirect_to)
  const { from, ...values } = Object.fromEntries(new URL(redirect_to).searchParams)
  return values
}

export const token = (form) => send('POST /api/oauth/token', { form: new URLSearchParams(form) })
export const redeem = ({ client_id }, code, change = {}) =>
  token({
    grant_type: 'authorization_code',
    client_id,
    code,
    redirect_uri: BACK,
    code_verifier: VERIFIER,
    ...change,
  })
export const refresh = ({ client_id }, refresh_token, change = {}) =>
  token({ grant_type: 'refresh_token', client_id, refresh_token, ...change })

/** Checks that the answer is this error of RFC 6749. */
export async function fails(error, answered) {
  const { status, body, type } = await answered
  assert.deepEqual([status, body.error], [400, error])
  assert.match(type, /^application\/json/)
}

/** The tokens of an application that the person gives access. */
export async function access(as, client, scope = BOTH) {
  const { status, body } = await redeem(client, (await answer(as, client, { scope })).code)
  assert.equal(status, 200, JSON.stringify(body))
  return body
}

export function mcp(as, method, params = {}) {
  const version = '2026-07-28'
  const _meta = {
    'io.modelcontextprotocol/protocolVersion': version,
    'io.modelcontextprotocol/clientCapabilities': {},
  }
  return send('POST /mcp', {
    as,
    headers: {
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': version,
      'Mcp-Method': method,
      ...(params.name && { 'Mcp-Name': params.name }),
    },
    json: { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta } },
  })
}

export async function tool(as, name, args) {
  const { status, body } = await mcp(as, 'tools/call', { name, arguments: args })
  assert.equal(status, 200, JSON.stringify(body))
  return body.result
}
/** What the tool gives when it works. */
export async function result(as, name, args) {
  const { isError, structuredContent, content } = await tool(as, name, args)
  assert.ok(!isError, JSON.stringify(content))
  return structuredContent
}
export async function toolFails(code, as, name, args) {
  const { isError, content } = await tool(as, name, args)
  assert.equal(isError, true)
  assert.ok(content[0].text.includes(code), content[0].text)
}
/** Whether the access token works, checked with the status of the answer. */
export const works = async (as, status = 200) =>
  assert.equal((await mcp(as, 'tools/list')).status, status)
