// These need the site for themselves, so they run one after another before all others.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ADMIN_EMAIL, admin, ask, ids, person, pick, send } from './lib.mjs'

test('2.R6 2.R7 the first admin exists, and the last one keeps the role', async () => {
  const me = await admin()
  assert.deepEqual(pick(me, 'email', 'role'), { email: ADMIN_EMAIL, role: 'admin' })
  await ask(me, `PATCH /api/users/${me.id}`, '409 last_admin', { role: 'editor' })
  await ask(me, `PATCH /api/users/${me.id}`, 200, { role: 'admin' })
})

test('2.R8 9.R3 users are listed by id, 20 on a page', async () => {
  const me = await admin()
  const members = await Promise.all(Array.from({ length: 20 }, () => person()))
  const list = await ask(me, 'GET /api/users', 200)
  assert.deepEqual(pick(list, 'total', 'page', 'per_page'), { total: 21, page: 1, per_page: 20 })
  const all = [me, ...members].map(({ id }) => id).sort((a, b) => a - b)
  assert.deepEqual(ids(list), all.slice(0, 20))
  const second = await ask(me, 'GET /api/users?page=2', 200)
  assert.deepEqual(ids(second), all.slice(20))
  const member = members.find(({ id }) => id === all[20])
  assert.deepEqual(second.items, [pick(member, 'id', 'email', 'name', 'role', 'created_at')])
})

test('2.R7 two admins who demote each other at the same moment leave one', async () => {
  const me = await admin()
  const other = await person('admin')
  for (let round = 0; round < 5; round++) {
    const answers = await Promise.all([
      send(me, `PATCH /api/users/${other.id}`, { role: 'editor' }),
      send(other, `PATCH /api/users/${me.id}`, { role: 'editor' }),
    ])
    assert.equal(answers.filter(({ status }) => status === 200).length, 1, answers.map(({ text }) => text).join())
    const [winner, loser] = answers[0].status === 200 ? [me, other] : [other, me]
    await ask(winner, `PATCH /api/users/${loser.id}`, 200, { role: 'admin' })
  }
  await ask(me, `PATCH /api/users/${other.id}`, 200, { role: 'member' })
})
