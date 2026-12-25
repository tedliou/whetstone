import { test } from 'node:test'

import { admin, all, assert, ok, person, refused, send, setRole } from './lib.mjs'

test('2-R6, 2-R7 there is always an admin', async () => {
  const first = await admin()
  const admins = async (as) => (await all('/api/users', as)).filter(({ role }) => role === 'admin')
  assert.deepEqual((await admins(first)).map(({ email }) => email), [first.email])
  const json = { role: 'editor' }
  await refused(409, 'last_admin', `PATCH /api/users/${first.id}`, { as: first, json })

  const second = await person('admin')
  const race = await Promise.all([
    send(`PATCH /api/users/${second.id}`, { as: first, json }),
    send(`PATCH /api/users/${first.id}`, { as: second, json }),
  ])
  const done = race.filter(({ status }) => status === 200)
  // Leaves the first admin alone again.
  if (race[1].status === 200) {
    await ok(200, `PATCH /api/users/${first.id}`, { as: second, json: { role: 'admin' } })
    await setRole(second, 'member')
  }
  assert.equal(done.length, 1, 'one of them stays an admin')
  assert.deepEqual((await admins(first)).map(({ email }) => email), [first.email])
})
