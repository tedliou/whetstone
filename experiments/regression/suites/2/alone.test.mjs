import assert from 'node:assert/strict'
import { test } from 'node:test'
import { admin, all, is, person } from './lib.mjs'

test('2-R6 2-R7 there is one first admin, and one admin always stays', async () => {
  const first = await admin()
  const me = is(await first.get('/users/me'), 200)
  const admins = async (who) => (await all(who, '/users')).filter(({ role }) => role === 'admin')
  assert.deepEqual(await admins(first), [me])
  is(await first.patch(`/users/${me.id}`, { role: 'editor' }), 409, 'last_admin')

  // Two admins demote each other at the same moment.
  const second = await person('admin')
  for (let round = 0; round < 3; round++) {
    const answers = await Promise.all([
      first.patch(`/users/${second.id}`, { role: 'editor' }),
      second.patch(`/users/${me.id}`, { role: 'editor' }),
    ])
    const firstStays = answers[0].status === 200
    const [stays, goes] = firstStays ? [first, second.id] : [second, me.id]
    const left = await admins(stays)
    // Put the site back before anything can fail.
    is(await stays.patch(`/users/${goes}`, { role: 'admin' }), 200)
    assert.equal(answers.filter(({ status }) => status === 200).length, 1)
    // The other had lost the role, or was the last one.
    assert.ok(answers.some(({ status }) => [403, 409].includes(status)))
    assert.equal(left.length, 1)
  }
  is(await first.delete(`/users/${second.id}`), 204)
})
