import { test } from 'node:test'

import * as lib from '../lib.mjs'
import { access, register, result, toolFails } from '../oauth.mjs'

const { admin, assert, comment, edit, ids, invalid, people, publish } = lib
const { read, refused, remove, send, titles, together, unique, url, write } = lib

const create = (as, json) => ['POST /api/posts', { as, json }]

together('spec 3: posts', () => {
  test('3-R1 creating a post', async () => {
    const [ann, member] = await people('author', 'member')
    const { status, headers, body } = await send(...create(ann, { title: '  My day  ' }))
    assert.equal(status, 201)
    assert.ok(headers.get('location').endsWith(url(body)))
    assert.ok(headers.get('etag'))
    const { id, slug, created_at, updated_at, ...rest } = body
    assert.ok(Number.isInteger(id) && Date.parse(created_at) && Date.parse(updated_at))
    assert.match(slug, /^my-day/)
    assert.deepEqual(rest, {
      title: 'My day',
      body: '',
      html: '',
      status: 'draft',
      author: { id: ann.id, name: ann.name },
      categories: [],
      tags: [],
      cover: null,
      comment_count: 0,
      publish_at: null,
      published_at: null,
    })
    const published = await publish(ann)
    assert.equal(published.status, 'published')
    assert.ok(Date.parse(published.published_at))
    await refused(403, 'forbidden', ...create(member, { title: 'x' }))
    await refused(401, 'unauthorized', ...create(undefined, { title: 'x' }))
    for (const title of ['  ', 'x'.repeat(201), undefined]) await invalid(...create(ann, { title }))
    await invalid(...create(ann, { title: 'x', status: 'secret' }))
    await write(ann, { title: 'x'.repeat(200) })
  })

  test('3-R2, 3-R3 a slug made from the title', async () => {
    const [ann] = await people('author')
    const made = {
      'Hello, World!': 'hello-world',
      '你好 世界': '你好-世界',
      '?!': 'post',
      New: 'new-2',
      ' --a__B  9-- ': 'a-b-9',
    }
    for (const [title, slug] of Object.entries(made)) {
      const post = await write(ann, { title })
      const again = await write(ann, { title })
      assert.equal(post.slug, slug)
      assert.equal(again.slug, slug === 'new-2' ? 'new-3' : `${slug}-2`)
      for (const each of [post, again]) await remove(ann, each)
    }
    const long = `${unique()} ${'x'.repeat(100)}`
    assert.equal((await write(ann, { title: long })).slug, long.slice(0, 80).replace(' ', '-'))
    const second = (await write(ann, { title: long })).slug
    assert.ok(second.endsWith('-2') && second.length <= 80)
  })

  test('3-R3 a slug that is given, and one title five times at once', async () => {
    const [ann] = await people('author')
    const slug = `${unique()}-é-1`
    const post = await write(ann, { slug })
    assert.equal(post.slug, slug)
    await refused(409, 'slug_taken', ...create(ann, { title: 'x', slug }))
    for (const wrong of ['', 'A', 'a b', '-a', 'a-', 'a--b', 'a_b', 'x'.repeat(81)])
      await invalid(...create(ann, { title: 'x', slug: wrong }))
    const { status } = await send(...create(ann, { title: 'x', slug: 'new' }))
    assert.ok([409, 422].includes(status))
    assert.equal((await edit(ann, post, { title: 'Something else' })).slug, slug)

    const title = unique()
    const posts = await Promise.all(Array.from({ length: 5 }, () => write(ann, { title })))
    const slugs = [title, `${title}-2`, `${title}-3`, `${title}-4`, `${title}-5`]
    assert.deepEqual(posts.map((each) => each.slug).sort(), slugs)
  })

  test('3-R4 html is safe', async () => {
    const body = [
      '# Head',
      '**bold** [good](https://example.com/) [bad](javascript:alert(1))',
      '<script>alert(2)</script>',
      '<img src="x" onerror="alert(3)"> <a href="javascript:alert(4)" onclick="alert(5)">a</a>',
      '<iframe src="javascript:alert(6)"></iframe> <svg onload="alert(7)"></svg>',
    ].join('\n\n')
    const [ann] = await people('author')
    const post = await write(ann, { body })
    assert.equal(post.body, body)
    assert.match(post.html, /<h1>Head<\/h1>/)
    assert.match(post.html, /<strong>bold<\/strong>/)
    assert.match(post.html, /<a href="https:\/\/example\.com\/"/)
    assert.doesNotMatch(post.html, /<script|<iframe|<[^>]*(\son\w+=|javascript:)/i)
  })

  test('3-R5 lists', async () => {
    const [ann, bea, editor, member] = await people('author', 'author', 'editor', 'member')
    const word = unique()
    const list = (query, as) => titles(`/api/posts?q=${word}&${query}`, as)
    const a = await write(ann, { title: `${word} a` })
    await publish(bea, { title: `${word} b` })
    await publish(ann, { title: `${word} c` })
    await write(ann, { title: `${word} d` })
    await write(bea, { title: `${word} e` })
    await edit(ann, a, { status: 'published' })
    assert.deepEqual(await list(''), [`${word} a`, `${word} c`, `${word} b`])
    assert.deepEqual(await list('mine=true', ann), [`${word} a`, `${word} c`])
    assert.deepEqual(await list('status=draft', ann), [`${word} d`])
    assert.deepEqual((await list('status=draft', editor)).sort(), [`${word} d`, `${word} e`])
    assert.deepEqual((await list('status=draft', await admin())).length, 2)
    assert.deepEqual(await list('status=draft&mine=true', editor), [])
    await refused(401, 'unauthorized', 'GET /api/posts?status=draft')
    await refused(403, 'forbidden', 'GET /api/posts?status=draft', { as: member })

    const everything = await lib.all('/api/posts')
    const inOrder = everything.toSorted(
      (x, y) => y.published_at.localeCompare(x.published_at) || y.id - x.id,
    )
    assert.deepEqual(ids(everything), ids(inOrder))
  })

  test('3-R6, 3-R7, 9-R5 who may see and change a post', async () => {
    const [ann, bea, editor, member] = await people('author', 'author', 'editor', 'member')
    const draft = await write(ann)
    const post = await publish(ann)
    const change = (as, { slug, etag }) => [
      [`PATCH ${url(slug)}`, { as, json: { title: 'Changed' }, ifMatch: etag }],
      [`DELETE ${url(slug)}`, { as, ifMatch: etag }],
    ]
    for (const as of [undefined, bea, member]) {
      await refused(404, 'not_found', `GET ${url(draft)}`, { as })
      assert.equal((await read(as, post)).id, post.id)
    }
    for (const as of [bea, member])
      for (const request of change(as, draft)) await refused(404, 'not_found', ...request)
    // An author does not change what is published, also when it is their own.
    for (const as of [ann, bea, member])
      for (const request of change(as, post)) await refused(403, 'forbidden', ...request)
    for (const request of change(undefined, post)) await refused(401, 'unauthorized', ...request)

    const changed = await edit(ann, draft, { title: 'Mine', body: 'Text', slug: unique() })
    assert.deepEqual([changed.title, changed.body], ['Mine', 'Text'])
    const { etag, ...shown } = await read(editor, changed)
    assert.deepEqual({ ...shown, etag }, changed)
    await remove(ann, changed)
    await refused(404, 'not_found', `GET ${url(changed)}`, { as: ann })

    const theirs = await edit(editor, post, { title: 'By the editor' })
    assert.equal(theirs.author.id, ann.id)
    assert.equal(theirs.published_at, post.published_at)
    const hidden = await edit(await admin(), theirs, { status: 'draft' })
    await refused(404, 'not_found', `GET ${url(post)}`)
    assert.equal((await read(ann, hidden)).status, 'draft')
    const again = await edit(ann, hidden, { status: 'published' })
    assert.equal(again.published_at, post.published_at)
    await remove(editor, again)
    await refused(404, 'not_found', `GET ${url(post)}`)
  })

  test('3-R8 nobody overwrites the work of another', async () => {
    const [ann, editor] = await people('author', 'editor')
    const post = await write(ann)
    assert.equal((await read(editor, post)).etag, post.etag)
    const changed = await edit(ann, post, { title: 'First' })
    assert.notEqual(changed.etag, post.etag)
    const json = { title: 'Second' }
    for (const line of [`PATCH ${url(post)}`, `DELETE ${url(post)}`]) {
      await refused(412, 'outdated', line, { as: editor, json, ifMatch: post.etag })
      await refused(428, 'precondition_required', line, { as: editor, json })
    }
    assert.equal((await read(ann, post)).title, 'First')
    const race = await Promise.all(
      [ann, editor].map((as) => send(`PATCH ${url(post)}`, { as, json, ifMatch: changed.etag })),
    )
    assert.deepEqual(race.map(({ status }) => status).sort(), [200, 412])
  })
})

together('spec 9: old addresses', () => {
  const leads = async (as, from, to) => {
    const { status, headers } = await send(`GET ${url(from)}`, { as })
    assert.equal(status, 308)
    assert.equal(new URL(headers.get('location'), lib.BASE).pathname, url(to))
  }

  test('9-R4 lead to the post, for GET alone', async () => {
    const [ann, editor] = await people('author', 'editor')
    const [a, b, c] = [unique(), unique(), `${unique()}-é`]
    let post = await publish(ann, { slug: a })
    for (const slug of [b, c]) post = await edit(editor, post, { slug })
    for (const old of [a, b]) await leads(undefined, old, c)
    const { id } = await comment(ann, post)
    const { etag: ifMatch } = post
    for (const [line, options] of [
      [`PATCH ${url(a)}`, { json: { title: 'x' }, ifMatch }],
      [`DELETE ${url(a)}`, { ifMatch }],
      [`GET ${url(a)}/comments`],
      [`POST ${url(a)}/comments`, { json: { body: 'x', parent_id: id } }],
      [`GET ${url(a)}/revisions`],
    ])
      await refused(404, 'not_found', line, { as: editor, ...options })
    const { access_token } = await access(ann, await register())
    await toolFails('not_found', access_token, 'get_post', { slug: a })
    assert.equal((await result(access_token, 'get_post', { slug: c })).id, post.id)

    // Only for people who may see the post.
    post = await edit(editor, post, { status: 'draft' })
    await refused(404, 'not_found', `GET ${url(a)}`)
    await leads(ann, a, c)
    // Back to the first address.
    post = await edit(ann, post, { slug: a })
    assert.equal((await read(ann, a)).id, post.id)
    await leads(ann, c, a)
  })

  test('9-R4 are free for who chooses one by hand', async () => {
    const [editor] = await people('editor')
    const [old, now, other] = [unique(), unique(), unique()]
    const post = await edit(editor, await publish(editor, { slug: old }), { slug: now })
    assert.equal((await publish(editor, { title: old })).slug, `${old}-2`)
    await leads(undefined, old, now)
    const second = await publish(editor, { slug: old })
    assert.equal((await read(undefined, old)).id, second.id)
    await edit(editor, second, { slug: other })
    await leads(undefined, old, other)
    // The same by a change of a post.
    await edit(editor, await publish(editor), { slug: old })
    assert.notEqual((await read(undefined, old)).id, second.id)
    await refused(409, 'slug_taken', `PATCH ${url(now)}`, {
      as: editor,
      json: { slug: old },
      ifMatch: post.etag,
    })
  })
})
