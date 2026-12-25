import { test } from 'node:test'

import * as lib from '../lib.mjs'
import { access, register, result } from '../oauth.mjs'

const { all, assert, comment, edit, eventually, ids, inSeconds, invalid, ok, people, person } = lib
const { publish, read, refused, remove, sameTime, send, titles, together, unique, url, write } = lib

const create = (as, json) => ['POST /api/posts', { as, json: { title: 'x', ...json } }]
const revisions = (as, post) => all(`${url(post)}/revisions`, as)

together('spec 8: scheduled posts and earlier versions', () => {
  test('8-R1, 8-R4 scheduling', async () => {
    const [ann] = await people('author')
    const time = new Date(Date.now() + 86_400_000).toISOString().slice(0, 19)
    const later = `${time}+08:00`
    let post = await write(ann, { status: 'scheduled', publish_at: later })
    assert.deepEqual([post.status, post.published_at], ['scheduled', null])
    sameTime(post.publish_at, later)
    assert.match(post.publish_at, /(Z|\+00:00)$/)
    for (const publish_at of [undefined, null, inSeconds(-1), time, 'soon'])
      await invalid(...create(ann, { status: 'scheduled', publish_at }))
    const draft = await write(ann, { publish_at: later })
    assert.deepEqual([draft.status, draft.publish_at], ['draft', null])
    await invalid(`PATCH ${url(draft)}`, {
      as: ann,
      json: { status: 'scheduled' },
      ifMatch: draft.etag,
    })

    post = await edit(ann, post, { title: 'Still scheduled' })
    assert.equal(post.status, 'scheduled')
    sameTime(post.publish_at, later)
    post = await edit(ann, post, { status: 'draft' })
    assert.deepEqual([post.status, post.publish_at, post.published_at], ['draft', null, null])
    post = await edit(ann, post, { status: 'scheduled', publish_at: later })
    post = await edit(ann, post, { status: 'published' })
    assert.deepEqual([post.status, post.publish_at], ['published', null])
    assert.ok(Math.abs(Date.parse(post.published_at) - Date.now()) < 60_000)
    assert.equal((await read(undefined, post)).id, post.id)
  })

  test('8-R2, 8-R4, 9-R5 a post appears at its time', async () => {
    const [ann, bea, editor] = [await person('author'), ...(await people('author', 'editor'))]
    const word = unique()
    const category = await ok(201, 'POST /api/categories', { as: editor, json: { name: word } })
    const { access_token } = await access(ann, await register())
    // Published before, so it keeps its first time.
    const old = await publish(ann, { title: `${word} old` })
    const hidden = await edit(editor, old, { status: 'scheduled', publish_at: inSeconds(60) })
    await refused(404, 'not_found', `GET ${url(old)}`)
    const publish_at = inSeconds(8)
    await edit(editor, hidden, { status: 'scheduled', publish_at })
    let post = await write(ann, {
      title: `${word} new`,
      tags: [word],
      category_ids: [category.id],
      status: 'scheduled',
      publish_at,
    })
    // Until then it belongs to its author.
    post = await edit(ann, post, { body: 'Changed' })

    const counts = async () => [
      (await ok(200, 'GET /api/categories')).find(({ id }) => id === category.id).post_count,
      (await ok(200, 'GET /api/tags')).find(({ name }) => name === word)?.post_count ?? 0,
      (await titles(`/api/posts?category=${word}`)).length,
      (await titles(`/api/posts?tag=${word}`)).length,
      (await titles(`/api/posts?q=${word}`)).length,
      (await result(access_token, 'search_posts', { query: word })).total,
    ]
    assert.deepEqual(await counts(), [0, 0, 0, 0, 0, 0])
    for (const as of [undefined, bea]) await refused(404, 'not_found', `GET ${url(post)}`, { as })
    await refused(404, 'not_found', `POST ${url(post)}/comments`, { as: ann, json: { body: 'x' } })
    assert.equal((await result(access_token, 'get_post', { slug: post.slug })).status, 'scheduled')
    assert.ok(Date.now() < Date.parse(publish_at), 'too slow to see it before its time')

    const now = await eventually(() => read(undefined, post))
    assert.ok(Date.now() >= Date.parse(publish_at) - 500)
    assert.deepEqual([now.status, now.publish_at, now.etag], ['published', null, post.etag])
    sameTime(now.published_at, publish_at)
    assert.deepEqual(await counts(), [1, 1, 1, 1, 2, 2])
    const again = await read(undefined, old)
    assert.deepEqual([again.status, again.published_at], ['published', old.published_at])
    assert.deepEqual(await titles(`/api/posts?status=scheduled&q=${word}`, ann), [])
    await comment(ann, post)
    // Now it is up to the editors, with the version that was read before.
    const change = { json: { title: 'x' }, ifMatch: post.etag }
    await refused(403, 'forbidden', `PATCH ${url(post)}`, { as: ann, ...change })
    await edit(editor, post, { title: 'By the editor' })
  })

  test('8-R3 the list of scheduled posts', async () => {
    const [ann, bea, editor, member] = await people('author', 'author', 'editor', 'member')
    const word = unique()
    const add = (as, name, hours) =>
      write(as, {
        title: `${word} ${name}`,
        status: 'scheduled',
        publish_at: inSeconds(hours * 3600),
      })
    await add(ann, 'b', 2)
    await add(bea, 'c', 3)
    await add(ann, 'a', 1)
    const path = `/api/posts?status=scheduled&q=${word}`
    assert.deepEqual(await titles(path, editor), [`${word} a`, `${word} b`, `${word} c`])
    assert.deepEqual(await titles(path, ann), [`${word} a`, `${word} b`])
    await refused(401, 'unauthorized', `GET ${path}`)
    await refused(403, 'forbidden', `GET ${path}`, { as: member })
  })

  test('8-R5, 9-R5 earlier versions', async () => {
    const [ann, bea, editor, member] = await people('author', 'author', 'editor', 'member')
    const first = await write(ann, { title: 'One', body: 'a' })
    const second = await edit(editor, first, { title: 'Two' })
    const third = await edit(ann, second, { body: 'b' })
    const list = await revisions(ann, first)
    const author = ({ id, name }) => ({ id, name })
    assert.deepEqual(
      list.map((each) => [each.title, each.author]),
      [
        ['Two', author(editor)],
        ['One', author(ann)],
      ],
    )
    sameTime(list[1].created_at, first.created_at)
    sameTime(list[0].created_at, second.updated_at)
    assert.deepEqual(Object.keys(list[0]).sort(), ['author', 'created_at', 'id', 'title'])
    const line = `GET ${url(first)}/revisions`
    const page = await ok(200, `${line}?per_page=1&page=2`, { as: ann })
    assert.deepEqual([page.total, ids(page.items)], [2, [list[1].id]])
    const one = await ok(200, `${line}/${list[1].id}`, { as: ann })
    assert.deepEqual(one, { ...list[1], body: 'a' })

    for (const path of [line, `${line}/${list[0].id}`])
      for (const as of [undefined, bea, member]) await refused(404, 'not_found', path, { as })
    const post = await edit(ann, third, { status: 'published' })
    for (const path of [line, `${line}/${list[0].id}`]) {
      for (const as of [bea, member]) await refused(403, 'forbidden', path, { as })
      await refused(401, 'unauthorized', path)
      // The author still reads them, but restores none.
      for (const as of [ann, editor]) await ok(200, path, { as })
    }
    const restore = `POST ${url(first)}/revisions/${list[1].id}/restore`
    await refused(403, 'forbidden', restore, { as: ann, ifMatch: post.etag })
    const elsewhere = await write(ann)
    await refused(404, 'not_found', `GET ${url(elsewhere)}/revisions/${list[0].id}`, { as: ann })
  })

  test('8-R6 restoring a version', async () => {
    const [ann, editor] = await people('author', 'editor')
    const first = await write(ann, { title: 'One', body: 'a', tags: ['x'] })
    const second = await edit(ann, first, { title: 'Two', body: 'b', tags: ['y'], slug: unique() })
    const [{ id }] = await revisions(ann, second)
    const line = `POST ${url(second)}/revisions/${id}/restore`
    await refused(428, 'precondition_required', line, { as: editor })
    await refused(412, 'outdated', line, { as: editor, ifMatch: first.etag })
    const { status, headers, body } = await send(line, { as: editor, ifMatch: second.etag })
    assert.equal(status, 200)
    const { etag, updated_at, ...kept } = second
    const { updated_at: restored, ...post } = body
    assert.deepEqual(post, { ...kept, title: 'One', body: 'a', html: first.html })
    assert.notEqual(headers.get('etag'), etag)
    await edit(ann, { ...body, etag: headers.get('etag') }, { title: 'Three' })
    assert.deepEqual(
      (await revisions(ann, second)).map((each) => [each.title, each.author.id]),
      [
        ['One', editor.id],
        ['Two', ann.id],
        ['One', ann.id],
      ],
    )
    sameTime((await revisions(ann, second))[0].created_at, restored)
  })

  test('8-R7 at most 50 versions', async () => {
    const [ann] = await people('author')
    let post = await write(ann, { title: 'Version 0', body: 'a' })
    post = await edit(ann, post, { title: 'Version 0', body: 'a', tags: ['x'], slug: unique() })
    assert.deepEqual(await revisions(ann, post), [])
    for (let n = 1; n <= 52; n++) post = await edit(ann, post, { title: `Version ${n}` })
    const kept = (await revisions(ann, post)).map(({ title }) => title)
    assert.deepEqual([kept.length, kept[0], kept[49]], [50, 'Version 51', 'Version 2'])
    await remove(ann, post)
  })
})
