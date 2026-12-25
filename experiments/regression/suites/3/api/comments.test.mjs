import { test } from 'node:test'

import * as lib from '../lib.mjs'
import { answer, fails, redeem, register } from '../oauth.mjs'

const { admin, all, assert, comment, ids, invalid, moderate, ok, people, person } = lib
const { publish, read, refused, send, sleep, together, url, write } = lib

const add = (post, as, json) => [`POST ${url(post)}/comments`, { as, json: { body: 'x', ...json } }]
const shown = async (post, as) => ids(await all(`${url(post)}/comments`, as))
const count = async (post) => (await read(undefined, post)).comment_count

together('spec 5: comments', () => {
  test('5-R1 writing a comment', async () => {
    const [ann, bea] = await people('author', 'author')
    const [writer, post, other] = [await person(), await publish(ann), await publish(ann)]
    const { id, created_at, ...rest } = await comment(writer, post, { body: ' <b>Hi</b>\nyou ' })
    assert.ok(Date.parse(created_at))
    assert.deepEqual(rest, {
      body: '<b>Hi</b>\nyou',
      status: 'pending',
      author: { id: writer.id, name: writer.name },
      parent_id: null,
    })
    await comment(writer, post, { body: 'x'.repeat(2000) })
    for (const body of [' ', 'x'.repeat(2001), undefined])
      await invalid(...add(post, writer, { body }))
    await refused(401, 'unauthorized', ...add(post))
    await refused(404, 'not_found', ...add(await write(ann), ann))

    const [first, elsewhere, gone] = [
      await comment(ann, post),
      await comment(bea, other),
      await comment(ann, post),
    ]
    await comment(bea, post, { parent_id: gone.id })
    await ok(204, `DELETE /api/comments/${gone.id}`, { as: ann })
    assert.equal((await comment(ann, post, { parent_id: first.id })).parent_id, first.id)
    for (const parent_id of [id, elsewhere.id, gone.id, 999999999])
      await invalid(...add(post, writer, { parent_id }))
  })

  test('5-R2, 5-R3 what waits for approval, and who sees it', async () => {
    const [ann, editor] = [await person('author'), ...(await people('editor'))]
    const [writer, other] = [await person(), ...(await people('member'))]
    const [post, second] = [await publish(ann), await publish(ann)]
    const a = await comment(writer, post)
    const b = await comment(ann, post)
    const c = await comment(editor, post)
    assert.deepEqual([a, b, c].map(({ status }) => status), ['pending', 'approved', 'approved'])
    assert.deepEqual(await shown(post), [b.id, c.id])
    assert.deepEqual(await shown(post, other), [b.id, c.id])
    assert.deepEqual(await shown(post, writer), [a.id, b.id, c.id])
    assert.equal(await count(post), 2)
    await moderate(editor, a, 'approved')
    assert.equal((await comment(writer, second)).status, 'approved')
    assert.deepEqual(await shown(post), [a.id, b.id, c.id])
    const page = await ok(200, `GET ${url(post)}/comments?per_page=2&page=2`)
    assert.deepEqual([page.total, ids(page.items)], [3, [c.id]])
    const [listed] = (await ok(200, `GET /api/posts?q=${post.title}`)).items
    assert.equal(listed.comment_count, 3)
  })

  test('5-R4, 9-R5 moderation', async () => {
    const [ann, bea, editor] = await people('author', 'author', 'editor')
    const writer = await person()
    const [post, other] = [await publish(ann), await publish(bea)]
    const a = await comment(writer, post)
    const b = await comment(writer, other)
    const c = await comment(writer, post)
    const list = async (as, status) =>
      (await all(`/api/comments${status ? `?status=${status}` : ''}`, as)).filter((each) =>
        [a.id, b.id, c.id].includes(each.id),
      )
    const waiting = await list(editor)
    assert.deepEqual(ids(waiting), [a.id, b.id, c.id])
    assert.deepEqual(waiting[0], { ...a, post: { slug: post.slug, title: post.title } })
    assert.deepEqual(ids(await list(ann)), [a.id, c.id])
    await refused(403, 'forbidden', 'GET /api/comments', { as: writer })
    await refused(401, 'unauthorized', 'GET /api/comments')

    // An author moderates on their own post, though it is published.
    assert.equal((await moderate(ann, a, 'spam')).status, 'spam')
    assert.deepEqual(ids(await list(ann, 'spam')), [a.id])
    await moderate(await admin(), b, 'approved')
    assert.deepEqual(ids(await list(editor, 'approved')), [b.id])
    assert.deepEqual(ids(await list(ann, 'approved')), [])
    await moderate(editor, b, 'pending')
    assert.deepEqual(ids(await list(bea)), [b.id])
    const change = [`PATCH /api/comments/${b.id}`, { json: { status: 'approved' } }]
    for (const as of [ann, writer]) await refused(403, 'forbidden', change[0], { as, ...change[1] })
    await invalid(change[0], { as: editor, json: { status: 'deleted' } })
    await invalid('GET /api/comments?status=deleted', { as: editor })
  })

  test('5-R5 deleting', async () => {
    const [ann, bea, editor] = [await person('author'), ...(await people('author', 'editor'))]
    const writer = await person()
    const post = await publish(ann)
    const drop = ({ id }, as) => ok(204, `DELETE /api/comments/${id}`, { as })
    const a = await comment(ann, post)
    const b = await comment(editor, post, { parent_id: a.id })
    const c = await comment(writer, post, { parent_id: b.id })
    await refused(403, 'forbidden', `DELETE /api/comments/${a.id}`, { as: writer })
    await refused(403, 'forbidden', `DELETE /api/comments/${a.id}`, { as: bea })
    await refused(401, 'unauthorized', `DELETE /api/comments/${a.id}`)
    await drop(a, ann)
    const [first, second] = await all(`${url(post)}/comments`)
    const { created_at } = a
    const kept = { id: a.id, body: null, status: 'deleted', author: null, parent_id: null }
    assert.deepEqual(first, { ...kept, created_at })
    assert.equal(second.id, b.id)
    assert.equal(await count(post), 1)
    // The reply below is still pending, and b keeps its place all the same.
    await drop(b, editor)
    assert.deepEqual(await shown(post), [a.id, b.id])
    await drop(c, writer)
    assert.deepEqual(await shown(post, editor), [])
    const d = await comment(bea, post)
    await drop(d, ann)
    assert.deepEqual([await shown(post), await count(post)], [[], 0])
  })

  test('5-R6, 5-R7 replies below a hidden comment', async () => {
    const ann = await person('author')
    const post = await publish(ann)
    const a = await comment(ann, post)
    const b = await comment(ann, post, { parent_id: a.id })
    const c = await comment(ann, post, { parent_id: b.id })
    const d = await comment(ann, post)
    for (const status of ['spam', 'pending']) {
      await moderate(ann, a, status)
      assert.deepEqual([await shown(post), await count(post)], [[d.id], 1])
    }
    await moderate(ann, b, 'spam')
    await moderate(ann, a, 'approved')
    assert.deepEqual([await shown(post), await count(post)], [[a.id, d.id], 2])
    await moderate(ann, b, 'approved')
    assert.deepEqual([await shown(post), await count(post)], [[a.id, b.id, c.id, d.id], 4])
  })

  // Together with the lifetime of a code of an application, which is as long.
  test('5-R8, 7-R9 five comments a minute, and a code for a minute', async () => {
    const ann = await person('author')
    const post = await publish(ann)
    const client = await register()
    const { code } = await answer(ann, client)
    const asked = Date.now()
    const tries = await Promise.all(Array.from({ length: 7 }, () => send(...add(post, ann))))
    const made = tries.filter(({ status }) => status === 201)
    assert.equal(made.length, 5)
    await ok(204, `DELETE /api/comments/${made[0].body.id}`, { as: ann })
    const { headers } = await refused(429, 'too_many_comments', ...add(post, ann))
    const wait = Number(headers.get('retry-after'))
    assert.ok(Number.isInteger(wait) && wait > 40 && wait <= 60, `Retry-After: ${wait}`)
    assert.equal(await count(post), 4)

    await sleep(Math.max(wait * 1000, asked + 60_500 - Date.now()))
    await comment(ann, post)
    await fails('invalid_grant', redeem(client, code))
  })
})
