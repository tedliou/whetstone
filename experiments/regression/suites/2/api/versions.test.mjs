import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as lib from '../lib.mjs'
import { change, is, people, person, sleep, soon, until, visitor, word, write } from '../lib.mjs'

describe('scheduled posts and earlier versions', { concurrency: 4 }, () => {
  test('8-R1 a scheduled post needs a time in the future', async () => {
    const author = await person('author')
    const status = 'scheduled'
    const time = soon(3600)
    const local = `${new Date(Date.parse(time) + 8 * 3600_000).toISOString().slice(0, 19)}+08:00`
    const post = await write(author, { status, publish_at: local })
    assert.equal(post.status, status)
    assert.match(post.publish_at, /(Z|\+00:00)$/)
    assert.equal(Date.parse(post.publish_at), Date.parse(time))
    assert.equal(post.published_at, null)
    const draft = await write(author)
    for (const publish_at of [undefined, null, soon(-60), local.slice(0, 19), 'soon']) {
      is(await author.post('/posts', { title: 'A', status, publish_at }), 422)
      is(await author.patch(`/posts/${draft.slug}`, { status, publish_at }, draft.etag), 422)
    }
  })

  test('8-R2 9-R5 a scheduled post is a draft until its time, and published from then on', async () => {
    const [ann, member, editor] = await people('author', 'member', 'any editor')
    const app = await lib.access(member, (await lib.application()).client_id)
    const w = word()
    const category = is(await editor.post('/categories', { name: w }), 201)
    const time = soon(6)
    const fields = { status: 'scheduled', publish_at: time, tags: [w], category_ids: [category.id] }
    // Of two with the same time, the highest id comes first.
    const twin = await write(ann, fields)
    const post = await write(ann, fields)
    const path = `/posts/${post.slug}`
    const counts = async () => {
      const [categories, tags] = [is(await visitor.get('/categories'), 200), is(await visitor.get('/tags'), 200)]
      const count = (list) => list.find(({ name }) => name === w)?.post_count ?? 0
      return [count(categories), count(tags)]
    }
    const listed = async (query) =>
      is(await visitor.get(`/posts?${query}`), 200).items.map(({ slug }) => slug)
    const lists = [`q=${post.title}`, `tag=${w}`, `category=${w}`]

    is(await visitor.get(path), 404, 'not_found')
    is(await member.get(path), 404, 'not_found')
    is(await member.post(`${path}/comments`, { body: 'Hi' }), 404, 'not_found')
    is(await visitor.get(`${path}/comments`), 404, 'not_found')
    for (const query of lists) assert.deepEqual(await listed(query), [])
    assert.deepEqual(await counts(), [0, 0])
    assert.match(await lib.use(app.access_token, 'get_post', { slug: post.slug }), /not_found/)
    assert.equal((await lib.use(app.access_token, 'search_posts', { query: post.title })).total, 0)
    const changed = await ann.patch(path, { body: 'More' }, post.etag)
    assert.equal(is(changed, 200).status, 'scheduled')
    assert.ok(Date.now() < Date.parse(time), 'the site was too slow for this test')

    await until(time)
    const now = is(await visitor.get(path), 200)
    assert.deepEqual([now.status, now.publish_at], ['published', null])
    assert.equal(Date.parse(now.published_at), Date.parse(time))
    assert.deepEqual(await listed(lists[0]), [post.slug])
    for (const query of lists.slice(1)) assert.deepEqual(await listed(query), [post.slug, twin.slug])
    assert.deepEqual(await counts(), [2, 2])
    is(await member.post(`${path}/comments`, { body: 'Hi' }), 201)
    assert.equal((await lib.use(app.access_token, 'get_post', { slug: post.slug })).status, 'published')
    assert.equal((await lib.use(app.access_token, 'search_posts', { query: post.title })).total, 1)
    const scheduled = is(await ann.get(`/posts?status=scheduled&q=${post.title}`), 200)
    assert.equal(scheduled.total, 0)
    // Its author may no longer change it, and the ETag from before still counts.
    is(await ann.patch(path, { title: 'X' }, changed.etag), 403, 'forbidden')
    is(await editor.patch(path, { title: 'X' }, changed.etag), 200)
  })

  test('8-R3 8-R4 the list of scheduled posts, and changing one before its time', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'any member')
    const w = word()
    const plan = (who, n) =>
      write(who, { title: `${w} ${n}`, status: 'scheduled', publish_at: soon(n * 1000) })
    const [late, first, middle] = [await plan(ann, 3), await plan(ann, 1), await plan(bob, 2)]
    const listed = async (who) =>
      is(await who.get(`/posts?status=scheduled&q=${w}`), 200).items.map(({ id }) => id)
    assert.deepEqual(await listed(ann), [first.id, late.id])
    assert.deepEqual(await listed(editor), [first.id, middle.id, late.id])
    is(await visitor.get('/posts?status=scheduled'), 401, 'unauthorized')
    is(await member.get('/posts?status=scheduled'), 403, 'forbidden')

    const draft = await change(ann, first.slug, { status: 'draft' })
    assert.deepEqual([draft.status, draft.publish_at], ['draft', null])
    const published = await change(ann, late.slug, { status: 'published' })
    assert.deepEqual([published.status, published.publish_at], ['published', null])
    assert.ok(Math.abs(Date.parse(published.published_at) - Date.now()) < 60_000)
    is(await visitor.get(`/posts/${late.slug}`), 200)

    // The first time it was published stays.
    const publish_at = soon(3)
    const again = await change(editor, late.slug, { status: 'scheduled', publish_at })
    assert.equal(Date.parse(again.publish_at), Date.parse(publish_at))
    is(await visitor.get(`/posts/${late.slug}`), 404, 'not_found')
    await until(publish_at)
    assert.equal(is(await visitor.get(`/posts/${late.slug}`), 200).published_at, published.published_at)
  })

  test('8-R5 9-R5 earlier versions', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'any member')
    const post = await write(ann, { title: 'One', body: 'First', slug: word() })
    const path = `/posts/${post.slug}/revisions`
    assert.deepEqual(is(await ann.get(path), 200), { items: [], total: 0, page: 1, per_page: 20 })
    await sleep(2100)
    const second = await change(editor, post.slug, { title: 'Two' })
    await sleep(2100)
    await change(ann, post.slug, { body: 'Third' })
    const { items, total } = is(await ann.get(path), 200)
    assert.equal(total, 2)
    const [b, a] = items
    const by = ({ id, name }) => ({ id, name })
    assert.deepEqual([b.title, b.author, a.title, a.author], ['Two', by(editor), 'One', by(ann)])
    // When that version was written, not when it was replaced.
    assert.ok(Math.abs(Date.parse(a.created_at) - Date.parse(post.created_at)) < 1000)
    assert.ok(Math.abs(Date.parse(b.created_at) - Date.parse(second.updated_at)) < 1000)
    assert.deepEqual(is(await ann.get(`${path}/${a.id}`), 200), { ...a, body: 'First' })
    assert.deepEqual(is(await ann.get(`${path}?per_page=1&page=2`), 200).items, [a])
    is(await ann.get(`${path}/999999999`), 404, 'not_found')
    const other = await write(ann)
    is(await ann.get(`/posts/${other.slug}/revisions/${a.id}`), 404, 'not_found')

    for (const each of [visitor, member, bob])
      for (const end of ['', `/${a.id}`]) is(await each.get(path + end), 404, 'not_found')
    await change(ann, post.slug, { status: 'published' })
    for (const end of ['', `/${a.id}`]) {
      is(await visitor.get(path + end), 401, 'unauthorized')
      for (const each of [member, bob]) is(await each.get(path + end), 403, 'forbidden')
      // The author of a published post can still read them.
      for (const each of [ann, editor]) is(await each.get(path + end), 200)
    }
    const { etag } = await ann.get(`/posts/${post.slug}`)
    const json = undefined
    const headers = { 'If-Match': etag }
    is(await ann.post(`${path}/${a.id}/restore`, json, headers), 403, 'forbidden')
  })

  test('8-R6 restoring a version', async () => {
    const [ann, editor] = await people('author', 'any editor')
    const category = is(await editor.post('/categories', { name: word() }), 201)
    const post = await write(ann, { title: 'One', body: 'First', slug: word() })
    const cover = is(await ann.upload(lib.png(4, 4)), 201)
    const more = { title: 'Two', body: 'Second', slug: word(), tags: ['x'], category_ids: [category.id], cover_id: cover.id }
    const now = await change(ann, post.slug, more)
    const path = `/posts/${now.slug}/revisions`
    const [{ id }] = is(await ann.get(path), 200).items
    const restore = (etag) => editor.post(`${path}/${id}/restore`, undefined, etag && { 'If-Match': etag })
    is(await restore(), 428, 'precondition_required')
    is(await restore(post.etag), 412, 'outdated')
    const response = await restore(now.etag)
    const { title, body, html, updated_at, ...rest } = is(response, 200)
    assert.deepEqual([title, body], ['One', 'First'])
    assert.match(html, /First/)
    for (const [key, value] of Object.entries(rest)) assert.deepEqual(value, now[key], key)
    assert.equal((await ann.get(`/posts/${now.slug}`)).etag, response.etag)
    is(await ann.patch(`/posts/${now.slug}`, { title: 'Four' }, response.etag), 200)
    const versions = is(await ann.get(path), 200).items
    assert.deepEqual(
      versions.map(({ title, author }) => [title, author.id]),
      [['One', editor.id], ['Two', ann.id], ['One', ann.id]],
    )
  })

  test('8-R7 the last 50 versions stay', async () => {
    const ann = await person('author')
    let { slug, etag } = await write(ann, { title: 'V0', slug: word() })
    const patch = async (json) => {
      const response = await ann.patch(`/posts/${slug}`, json, etag)
      is(response, 200)
      etag = response.etag
    }
    await patch({ title: 'V0', body: '' })
    await patch({ tags: ['x'] })
    assert.equal(is(await ann.get(`/posts/${slug}/revisions`), 200).total, 0)
    for (let n = 1; n <= 52; n++) await patch({ title: `V${n}` })
    const { items, total } = is(await ann.get(`/posts/${slug}/revisions?per_page=100`), 200)
    assert.equal(total, 50)
    assert.deepEqual([items[0].title, items[49].title, items.length], ['V51', 'V2', 50])
  })
})
