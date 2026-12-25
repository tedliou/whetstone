import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { all, is, people, person, publish, sleep, visitor, word, write } from '../lib.mjs'

const say = async (who, slug, body, parent_id) =>
  is(await who.post(`/posts/${slug}/comments`, { body, parent_id }), 201)
const listed = async (who, slug) => is(await who.get(`/posts/${slug}/comments?per_page=100`), 200).items
const set = async (who, { id }, status) => is(await who.patch(`/comments/${id}`, { status }), 200)
/** The count that a post shows, by itself and in a list. */
async function count(slug) {
  const post = is(await visitor.get(`/posts/${slug}`), 200)
  assert.deepEqual(is(await visitor.get(`/posts?q=${post.title}`), 200).items, [post])
  return post.comment_count
}

describe('comments', { concurrency: 4 }, () => {
  test('5-R8 at most 5 comments in 60 seconds', async () => {
    const [ann, member] = await people('author', 'member')
    const { slug } = await publish(ann)
    const start = Date.now()
    const send = () => member.post(`/posts/${slug}/comments`, { body: 'Hi' })
    const answers = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(send))
    const end = Date.now()
    const sent = answers.filter(({ status }) => status === 201)
    assert.equal(sent.length, 5)
    is(await member.delete(`/comments/${sent[0].body.id}`), 204)
    const late = await send()
    for (const response of [late, ...answers.filter((each) => !sent.includes(each))]) {
      is(response, 429, 'too_many_comments')
      const wait = Number(response.headers.get('retry-after'))
      assert.ok(Number.isInteger(wait) && wait > 45 && wait <= 60, `Retry-After ${wait}`)
    }
    await say(ann, slug, 'Another person')
    await sleep(start + 50_000 - Date.now())
    is(await send(), 429, 'too_many_comments')
    await sleep(end + 61_000 - Date.now())
    is(await send(), 201)
  })

  test('5-R1 5-R2 5-R3 writing and listing', async () => {
    const [ann, member, other] = await people('author', 'member', 'member')
    const [{ slug }, second, draft] = [await publish(ann), await publish(ann), await write(ann)]
    is(await visitor.post(`/posts/${slug}/comments`, { body: 'Hi' }), 401, 'unauthorized')
    is(await ann.post(`/posts/${draft.slug}/comments`, { body: 'Hi' }), 404, 'not_found')
    is(await ann.post(`/posts/${word()}/comments`, { body: 'Hi' }), 404, 'not_found')
    for (const body of ['  ', 'x'.repeat(2001)]) is(await ann.post(`/posts/${slug}/comments`, { body }), 422)

    // Of an author, approved at once.
    const { id, created_at, ...rest } = await say(ann, slug, ` ${'x'.repeat(2000)} `)
    assert.ok(Number.isInteger(id) && Math.abs(Date.parse(created_at) - Date.now()) < 60_000)
    const author = { id: ann.id, name: ann.name }
    assert.deepEqual(rest, { body: 'x'.repeat(2000), status: 'approved', author, parent_id: null })

    const first = await say(member, slug, '<b>one</b>', id)
    assert.deepEqual([first.status, first.parent_id, first.body], ['pending', id, '<b>one</b>'])
    for (const parent_id of [first.id, 999999999])
      is(await member.post(`/posts/${slug}/comments`, { body: 'Hi', parent_id }), 422)
    is(await member.post(`/posts/${second.slug}/comments`, { body: 'Hi', parent_id: id }), 422)
    const ids = async (who) => (await listed(who, slug)).map((each) => each.id)
    assert.deepEqual(await ids(visitor), [id])
    assert.deepEqual(await ids(other), [id])
    assert.deepEqual(await ids(member), [id, first.id])
    assert.equal(await count(slug), 1)

    // One approved comment, anywhere, is enough for the next ones.
    await set(ann, first, 'approved')
    const last = await say(member, second.slug, 'two')
    assert.equal(last.status, 'approved')
    assert.deepEqual(await listed(visitor, second.slug), [last])
    assert.equal((await say(other, second.slug, 'three')).status, 'pending')
    assert.deepEqual(await ids(visitor), [id, first.id])
    assert.equal(await count(slug), 2)
    const page = is(await visitor.get(`/posts/${slug}/comments?per_page=1&page=2`), 200)
    assert.deepEqual([page.items.map((each) => each.id), page.total, page.per_page], [[first.id], 2, 1])
    assert.equal(is(await visitor.get(`/posts/${slug}/comments`), 200).per_page, 20)
  })

  test('5-R4 moderating', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'member')
    const [own, foreign] = [await publish(ann), await publish(bob)]
    const [one, two, three] = [
      await say(member, own.slug, 'one'),
      await say(member, foreign.slug, 'two'),
      await say(member, own.slug, 'three'),
    ]
    is(await visitor.get('/comments'), 401, 'unauthorized')
    is(await member.get('/comments'), 403, 'forbidden')
    is(await member.patch(`/comments/${one.id}`, { status: 'approved' }), 403, 'forbidden')
    is(await ann.patch(`/comments/${two.id}`, { status: 'approved' }), 403, 'forbidden')
    is(await editor.patch(`/comments/${two.id}`, { status: 'gone' }), 422)
    is(await editor.patch('/comments/999999999', { status: 'spam' }), 404, 'not_found')

    const list = (who, status) => all(who, `/comments${status ? `?status=${status}` : ''}`)
    assert.equal(is(await ann.get('/comments'), 200).per_page, 20)
    const view = (comment, { slug, title }) => ({ ...comment, post: { slug, title } })
    assert.deepEqual(await list(ann), [view(one, own), view(three, own)])
    assert.deepEqual(await list(bob, 'pending'), [view(two, foreign)])
    const mine = async (status) =>
      (await list(editor, status)).filter(({ author }) => author?.id === member.id).map(({ id }) => id)
    assert.deepEqual(await mine(), [one.id, two.id, three.id])

    assert.equal((await set(ann, one, 'spam')).status, 'spam')
    assert.deepEqual((await list(ann, 'spam')).map(({ id }) => id), [one.id])
    assert.equal((await set(editor, two, 'approved')).status, 'approved')
    assert.deepEqual(await mine('approved'), [two.id])
    assert.deepEqual(await mine('pending'), [three.id])
    assert.equal((await set(editor, two, 'pending')).status, 'pending')
    assert.deepEqual(await listed(visitor, foreign.slug), [])
  })

  test('5-R5 5-R7 deleting keeps the place of replies', async () => {
    const [ann, bob, member, editor] = await people('author', 'author', 'member', 'any editor')
    const { slug } = await publish(ann)
    const a = await say(bob, slug, 'A')
    const b = await say(ann, slug, 'B', a.id)
    const c = await say(bob, slug, 'C', b.id)
    is(await visitor.delete(`/comments/${a.id}`), 401, 'unauthorized')
    is(await member.delete(`/comments/${a.id}`), 403, 'forbidden')
    is(await bob.delete(`/comments/${a.id}`), 204)
    const gone = (each) => ({ ...each, body: null, author: null, status: 'deleted' })
    assert.deepEqual(await listed(visitor, slug), [gone(a), b, c])
    assert.equal(await count(slug), 2)
    is(await editor.delete(`/comments/${b.id}`), 204)
    assert.deepEqual(await listed(visitor, slug), [gone(a), gone(b), c])
    assert.equal(await count(slug), 1)
    is(await ann.delete(`/comments/${c.id}`), 204)
    assert.deepEqual(await listed(visitor, slug), [])
    assert.equal(await count(slug), 0)

    // A reply that is not public keeps the place too.
    const d = await say(ann, slug, 'D')
    const e = await say(member, slug, 'E', d.id)
    is(await ann.delete(`/comments/${d.id}`), 204)
    assert.deepEqual(await listed(member, slug), [gone(d), e])
    is(await member.delete(`/comments/${e.id}`), 204)
    assert.deepEqual(await listed(member, slug), [])
  })

  test('5-R6 5-R7 what is below spam is not shown', async () => {
    const [ann, bob] = await people('author', 'author')
    const { slug } = await publish(ann)
    const a = await say(ann, slug, 'A')
    const b = await say(ann, slug, 'B', a.id)
    const c = await say(ann, slug, 'C', b.id)
    const d = await say(ann, slug, 'D')
    for (const status of ['spam', 'pending']) {
      await set(ann, a, status)
      assert.deepEqual(await listed(visitor, slug), [d])
      assert.equal(await count(slug), 1)
    }
    await set(ann, a, 'approved')
    assert.deepEqual(await listed(bob, slug), [a, b, c, d])
    assert.equal(await count(slug), 4)
  })
})
