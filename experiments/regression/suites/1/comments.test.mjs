import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, at, cast, ids, person, pick, publish, refuses, send, suite, unique, write } from './lib.mjs'

/** Nobody may write more than five of them in a minute, so most tests need writers of their own. */
const comment = (who, { slug }, body = 'Hello', parent, status = 201) =>
  ask(who, `POST ${at(slug)}/comments`, status, { body, parent_id: parent?.id })
const moderate = (who, { id }, status, code = 200) => ask(who, `PATCH /api/comments/${id}`, code, { status })
const list = (who, { slug }, query = '') => ask(who, `GET ${at(slug)}/comments${query}`, 200)
const shown = async (who, post) => ids(await list(who, post))
const count = async ({ slug }) => (await ask(null, `GET ${at(slug)}`, 200)).comment_count

suite('comments', () => {
  test('5.R1 5.R2 who writes a comment, and whether it appears at once', async () => {
    const [editor, admin, bob] = await cast('editor', 'admin', 'author2')
    const [member, post] = [await person(), await publish(bob)]
    await comment(null, post, 'x', undefined, 401)
    const first = await comment(member, post, '  <b>Hello</b>\nyou ')
    assert.deepEqual(first, { id: first.id, body: '<b>Hello</b>\nyou', status: 'pending', author: pick(member, 'id', 'name'), parent_id: null, created_at: first.created_at })
    assert.ok(Math.abs(new Date(first.created_at) - Date.now()) < 60_000)
    assert.equal((await comment(member, post)).status, 'pending')
    for (const who of [bob, editor, admin]) assert.equal((await comment(who, post)).status, 'approved')
    await moderate(editor, first, 'approved')
    const reply = await comment(member, await publish(editor))
    assert.equal(reply.status, 'approved')
  })

  test('5.R1 what a comment has to be', async () => {
    const [editor, author] = await cast('editor', 'author')
    const [post, other] = [await publish(author), await publish(author)]
    const path = `POST ${at(post.slug)}/comments`
    for (const body of ['  ', 'x'.repeat(2001)]) await refuses(author, path, { body }, 'body')
    const member = await person()
    const [there, pending] = [await comment(author, other, 'x'.repeat(2000)), await comment(member, post)]
    for (const parent of [there, pending, { id: 999999999 }]) await refuses(author, path, { body: 'x', parent_id: parent.id }, 'parent_id')
    await moderate(editor, pending, 'approved')
    assert.equal((await comment(author, post, 'x', pending)).parent_id, pending.id)
    await comment(author, await write(author), 'x', undefined, 404)
    await comment(author, { slug: unique() }, 'x', undefined, 404)
  })

  test('5.R3 5.R7 the approved ones, the oldest first, and the own pending ones', async () => {
    const [editor] = await cast('editor')
    const [ann, bob, member, other] = await Promise.all([person('author'), person('author'), person(), person()])
    const post = await publish(editor)
    assert.equal(post.comment_count, 0)
    const [a, b, c] = [await comment(ann, post), await comment(member, post), await comment(bob, post)]
    assert.deepEqual(await list(null, post), { items: [a, c], total: 2, page: 1, per_page: 20 })
    assert.deepEqual(await shown(member, post), [a.id, b.id, c.id])
    for (const who of [other, editor]) assert.deepEqual(await shown(who, post), [a.id, c.id])
    assert.deepEqual((await list(null, post, '?per_page=1&page=2')).items, [c])
    assert.equal(await count(post), 2)
    await moderate(editor, b, 'approved')
    await moderate(editor, a, 'spam')
    assert.deepEqual(await shown(null, post), [b.id, c.id])
    assert.deepEqual(await shown(ann, post), [b.id, c.id])
    assert.equal(await count(post), 2)
  })

  test('5.R4 9.R5 moderators see and set the status', async () => {
    const [editor, admin, reader] = await cast('editor', 'admin', 'member')
    const [ann, bob, member] = await Promise.all([person('author'), person('author'), person()])
    const [post, other] = [await publish(ann, { title: 'Of Ann' }), await publish(bob)]
    const [a, b, c] = [await comment(member, post), await comment(member, other), await comment(member, post)]
    const pending = (who, status = 200) => ask(who, 'GET /api/comments?per_page=100', status)
    await pending(null, 401)
    await pending(reader, 403)
    const own = await pending(ann)
    assert.deepEqual(own.items, [a, c].map((each) => ({ ...each, post: { slug: post.slug, title: 'Of Ann' } })))
    for (const who of [editor, admin]) {
      const all = ids(await pending(who)).filter((id) => [a.id, b.id, c.id].includes(id))
      assert.deepEqual(all, [a.id, b.id, c.id])
    }
    await moderate(null, a, 'approved', 401)
    for (const who of [reader, member, bob]) await moderate(who, a, 'approved', 403)
    for (const status of ['spam', 'pending', 'approved']) {
      assert.equal((await moderate(ann, a, status)).status, status)
      assert.deepEqual(ids(await ask(ann, `GET /api/comments?status=${status}`, 200)), status === 'pending' ? [a.id, c.id] : [a.id])
    }
    assert.equal((await moderate(editor, c, 'spam')).status, 'spam')
    assert.equal((await moderate(admin, b, 'approved')).status, 'approved')
    await moderate(editor, c, 'deleted', 422)
    await moderate(editor, { id: 999999999 }, 'spam', 404)
    await refuses(editor, 'GET /api/comments?status=deleted', undefined, 'status')
  })

  test('5.R5 a deleted comment keeps its place while something is below it', async () => {
    const [editor] = await cast('editor')
    const [ann, bob, member] = await Promise.all([person('author'), person('author'), person()])
    const post = await publish(ann)
    const drop = (who, { id }, status = 204) => ask(who, `DELETE /api/comments/${id}`, status)
    const a = await comment(bob, post, 'A')
    const b = await comment(bob, post, 'B', a)
    const c = await comment(bob, post, 'C', b)
    await drop(null, a, 401)
    await drop(member, a, 403)
    await drop(bob, a) // Its writer.
    const { items } = await list(null, post)
    assert.deepEqual(items[0], { ...a, body: null, author: null, status: 'deleted' })
    assert.deepEqual(ids({ items }), [a.id, b.id, c.id])
    assert.equal(await count(post), 2)
    await drop(ann, b) // The author of the post.
    assert.deepEqual(await shown(null, post), [a.id, b.id, c.id])
    await drop(editor, c)
    assert.deepEqual(await shown(null, post), [])
    await drop(editor, a, 404)
    // Also above one that is not approved.
    const d = await comment(bob, post, 'D')
    const e = await comment(member, post, 'E', d)
    await drop(bob, d)
    assert.deepEqual(await shown(null, post), [d.id])
    await drop(member, e)
    assert.deepEqual(await shown(null, post), [])
  })

  test('5.R6 what is below spam or a pending comment does not appear', async () => {
    const [editor] = await cast('editor')
    const [ann, bob] = await Promise.all([person('author'), person('author')])
    const post = await publish(editor)
    const a = await comment(ann, post, 'A')
    const b = await comment(bob, post, 'B', a)
    const c = await comment(ann, post, 'C', b)
    const d = await comment(bob, post, 'D')
    for (const status of ['spam', 'pending']) {
      await moderate(editor, a, status)
      assert.deepEqual(await shown(null, post), [d.id])
      assert.equal(await count(post), 1)
      await moderate(editor, a, 'approved')
      assert.deepEqual(await shown(null, post), [a.id, b.id, c.id, d.id])
      assert.equal(await count(post), 4)
    }
  })
})
