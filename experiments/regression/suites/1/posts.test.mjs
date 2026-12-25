import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE, ask, at, cast, change, etag, ids, is, person, pick, publish, refuses, remove, send, slugs, suite, unique, write } from './lib.mjs'

const FIELDS = ['author', 'body', 'categories', 'comment_count', 'cover', 'created_at', 'html', 'id', 'publish_at', 'published_at', 'slug', 'status', 'tags', 'title', 'updated_at']

suite('posts', () => {
  test('3.R1 who writes a post, and what they get', async () => {
    const [ann, editor, admin, member] = await cast('author', 'editor', 'admin', 'member')
    await write(null, {}, 401)
    await write(member, {}, 403)
    for (const who of [ann, editor, admin]) assert.equal((await write(who)).author.id, who.id)
    const response = await send(ann, 'POST /api/posts', { title: `  ${unique('T')}  ` })
    const post = is(response, 201)
    assert.deepEqual(Object.keys(post).sort(), FIELDS)
    assert.deepEqual(pick(post, 'body', 'html', 'status', 'published_at', 'author'), { body: '', html: '', status: 'draft', published_at: null, author: pick(ann, 'id', 'name') })
    assert.equal(post.title, post.title.trim())
    assert.equal(new URL(response.headers.get('location'), BASE).pathname, at(post.slug))
    assert.ok(response.headers.get('etag'))
    assert.deepEqual(await ask(ann, `GET ${at(post.slug)}`, 200), post)
    for (const title of [' ', 'x'.repeat(201)]) await refuses(ann, 'POST /api/posts', { title }, 'title')
    await write(ann, { title: ` ${'x'.repeat(200)} ` })
    await refuses(ann, 'POST /api/posts', { title: 'x', status: 'gone' }, 'status')
  })

  test('3.R2 3.R3 the slug that a title gives', async () => {
    const [ann] = await cast('author')
    const id = unique()
    for (const [title, slug] of [
      [`Hello, World! ${id}`, `hello-world-${id}`],
      [`你好 世界 ${id}`, `你好-世界-${id}`],
      [`--Hello, World! ${id}!`, `hello-world-${id}-2`],
      [`Hello world ${id}`, `hello-world-${id}-3`],
      [`${id} ${'x'.repeat(100)}`, `${id}-${'x'.repeat(80 - id.length - 1)}`],
    ]) {
      assert.equal((await write(ann, { title })).slug, slug)
    }
    const { slug } = await write(ann, { title: `${id} ${'x'.repeat(100)}` })
    assert.ok(slug.length <= 80 && slug.endsWith('-2'), slug)
    assert.match((await write(ann, { title: '?!' })).slug, /^post(-[2-9]|-\d\d+)?$/)
    assert.match((await write(ann, { title: 'New' })).slug, /^new-([2-9]|\d\d+)$/)
  })

  test('3.R3 a slug that is given', async () => {
    const [ann] = await cast('author')
    const slug = unique()
    assert.equal((await write(ann, { slug })).slug, slug)
    await write(ann, { slug }, '409 slug_taken')
    for (const wrong of ['', 'Upper', 'a--b', '-a', 'a-', 'a b', 'a/b', 'x'.repeat(81)]) {
      await refuses(ann, 'POST /api/posts', { title: 'x', slug: wrong }, 'slug')
    }
    assert.notEqual((await send(ann, 'POST /api/posts', { title: 'x', slug: 'new' })).status, 201)
    const other = await write(ann)
    await change(ann, other.slug, { slug }, '409 slug_taken')
    // The slug does not follow the title.
    assert.equal((await change(ann, slug, { title: unique('Other ') })).slug, slug)
  })

  test('3.R3 the same title at the same moment', async () => {
    const [ann] = await cast('author')
    const title = unique()
    const posts = await Promise.all(Array.from({ length: 5 }, () => write(ann, { title })))
    assert.deepEqual(slugs({ items: posts }).sort(), [title, ...[2, 3, 4, 5].map((number) => `${title}-${number}`)])
  })

  test('3.R4 the text is HTML that is safe', async () => {
    const [ann] = await cast('author')
    const html = async (body) => (await write(ann, { body })).html
    assert.match(await html('# One\n\nTwo *three* **four** [five](https://example.com)\n\n- six'), /<h1>One<\/h1>[^]*Two <em>three<\/em> <strong>four<\/strong> <a href="https:\/\/example\.com"[^>]*>five<\/a>[^]*<ul>\s*<li>six<\/li>/)
    for (const body of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '<a href="javascript:alert(1)">x</a>', '<iframe src="https://example.com"></iframe>']) {
      const [shown, tags] = [await html(body), /<[^>]*(script|onerror|javascript:|iframe)/i]
      assert.doesNotMatch(shown, tags, body)
    }
  })

  test('3.R5 published posts, the latest first', async () => {
    const [ann, bob] = await Promise.all([person('author'), cast('author').then(([bob]) => bob)])
    const tags = [unique()]
    const all = []
    for (const who of [ann, bob, ann]) all.unshift(await publish(who, { tags }))
    await write(ann, { tags })
    // It was made first, and is published last.
    const early = await write(ann, { tags })
    all.unshift(await change(ann, early.slug, { status: 'published' }))
    const list = await ask(null, `GET /api/posts?tag=${tags}`, 200)
    assert.deepEqual(list, { items: all, total: 4, page: 1, per_page: 20 })
    const page = await ask(null, `GET /api/posts?tag=${tags}&per_page=3&page=2`, 200)
    assert.deepEqual(page, { items: all.slice(3), total: 4, page: 2, per_page: 3 })
    const mine = await ask(ann, 'GET /api/posts?mine=true', 200)
    assert.deepEqual(ids(mine), ids({ items: all.filter(({ author }) => author.id === ann.id) }))
    await ask(null, 'GET /api/posts?mine=true', 401)
  })

  test('3.R5 8.R3 who sees drafts and scheduled posts in lists', async () => {
    const [bob, editor, admin, member] = await cast('author', 'editor', 'admin', 'member')
    const ann = await person('author')
    const tags = [unique()]
    const soon = (days) => new Date(Date.now() + days * 86_400_000).toISOString()
    for (const status of ['draft', 'scheduled']) {
      const own = [2, 1, 3].map((days) => ({ tags, status, ...(status === 'scheduled' && { publish_at: soon(days) }) }))
      const [second, first, third] = [await write(ann, own[0]), await write(ann, own[1]), await write(editor, own[2])]
      const path = `GET /api/posts?status=${status}`
      await ask(null, path, 401)
      await ask(member, path, 403)
      const list = async (who, more) => ids(await ask(who, path + more, 200))
      const sorted = (list) => (status === 'draft' ? list.sort() : list)
      assert.deepEqual(sorted(await list(ann, '')), sorted([first.id, second.id]))
      assert.deepEqual(await list(bob, `&tag=${tags}`), [])
      for (const who of [editor, admin]) {
        assert.deepEqual(sorted(await list(who, `&tag=${tags}`)), sorted([first.id, second.id, third.id]))
      }
      assert.deepEqual(await list(editor, `&tag=${tags}&mine=true`), [third.id])
    }
  })

  test('3.R6 a draft is only there for those who may edit it', async () => {
    const [ann, editor, admin, member, other] = await cast('author', 'editor', 'admin', 'member', 'author2')
    const { slug } = await write(ann)
    for (const who of [null, member, other]) await ask(who, `GET ${at(slug)}`, 404)
    for (const who of [ann, editor, admin]) await ask(who, `GET ${at(slug)}`, 200)
    await change(ann, slug, { status: 'published' })
    for (const who of [null, member, other]) await ask(who, `GET ${at(slug)}`, 200)
    await ask(null, `GET ${at(unique())}`, 404)
  })

  test('3.R7 9.R5 who changes and deletes a post', async () => {
    const [ann, editor, admin, member, other] = await cast('author', 'editor', 'admin', 'member', 'author2')
    for (const status of ['draft', 'published']) {
      const post = await write(ann, { status })
      const tag = { 'If-Match': await etag(ann, post.slug) }
      const refused = status === 'draft' ? [[null, 401], [member, 404], [other, 404]] : [[null, 401], [member, 403], [other, 403], [ann, 403]]
      for (const [who, code] of refused) {
        await ask(who, `PATCH ${at(post.slug)}`, code, { title: 'x' }, tag)
        await ask(who, `DELETE ${at(post.slug)}`, code, undefined, tag)
      }
      const allowed = status === 'draft' ? [ann, editor, admin] : [editor, admin]
      for (const who of allowed) {
        const changed = await change(who, post.slug, { title: 'Two', body: 'Three' })
        assert.deepEqual(pick(changed, 'id', 'title', 'body', 'html', 'status', 'author'), { ...pick(post, 'id', 'status', 'author'), title: 'Two', body: 'Three', html: changed.html })
        assert.match(changed.html, /<p>Three<\/p>/)
        await change(who, post.slug, { title: ' ' }, 422)
        const next = await write(ann, { status })
        await remove(who, next.slug)
        await ask(who, `GET ${at(next.slug)}`, 404)
      }
    }
  })

  test('3.R7 published_at stays that of the first time', async () => {
    const [editor] = await cast('editor')
    const { slug } = await write(editor)
    const { published_at } = await change(editor, slug, { status: 'published' })
    assert.ok(Math.abs(new Date(published_at) - Date.now()) < 60_000)
    assert.equal((await change(editor, slug, { status: 'draft' })).status, 'draft')
    await ask(null, `GET ${at(slug)}`, 404)
    assert.equal((await change(editor, slug, { status: 'published' })).published_at, published_at)
  })

  test('3.R8 nobody overwrites the work of another unseen', async () => {
    const [ann, editor] = await cast('author', 'editor')
    const created = await send(ann, 'POST /api/posts', { title: unique() })
    const path = at(created.body.slug)
    const seen = created.headers.get('etag')
    assert.equal(await etag(editor, created.body.slug), seen)
    for (const method of ['PATCH', 'DELETE']) await ask(ann, `${method} ${path}`, 428, method === 'PATCH' ? { body: 'x' } : undefined)
    const saved = await send(ann, `PATCH ${path}`, { body: 'one' }, { 'If-Match': seen })
    is(saved, 200)
    assert.notEqual(saved.headers.get('etag'), seen)
    for (const method of ['PATCH', 'DELETE']) await ask(editor, `${method} ${path}`, 412, method === 'PATCH' ? { body: 'two' } : undefined, { 'If-Match': seen })
    assert.equal((await ask(ann, `GET ${path}`, 200)).body, 'one')
    const again = { 'If-Match': saved.headers.get('etag') }
    const both = await Promise.all([ann, editor].map((who) => send(who, `PATCH ${path}`, { body: who.name }, again)))
    assert.deepEqual(both.map(({ status }) => status).sort(), [200, 412])
  })
})

suite('old addresses', () => {
  const leads = async (who, from, to) => {
    const response = await send(who, `GET ${at(from)}`)
    assert.equal(response.status, 308, response.text)
    assert.equal(new URL(response.headers.get('location'), BASE).pathname, at(to))
  }

  test('9.R4 an old slug leads to the current one in one step', async () => {
    const [editor, member] = await cast('editor', 'member')
    const [a, b, c] = ['你好-', 'b', 'c'].map(unique)
    await publish(editor, { slug: a })
    await change(editor, a, { slug: b })
    await leads(null, a, b)
    await change(editor, b, { slug: c })
    for (const old of [a, b]) for (const who of [null, member]) await leads(who, old, c)
    // Everything else does not know them.
    const tag = { 'If-Match': await etag(editor, c) }
    await ask(editor, `PATCH ${at(a)}`, 404, { title: 'x' }, tag)
    await ask(editor, `DELETE ${at(a)}`, 404, undefined, tag)
    await ask(editor, `GET ${at(a)}/revisions`, 404)
    await ask(null, `GET ${at(a)}/comments`, 404)
    await ask(editor, `POST ${at(a)}/comments`, 404, { body: 'x' })
    // Back to the first name.
    await change(editor, c, { slug: a })
    assert.equal((await ask(null, `GET ${at(a)}`, 200)).slug, a)
    for (const old of [b, c]) await leads(null, old, a)
    await change(editor, a, { status: 'draft' })
    for (const who of [null, member]) await ask(who, `GET ${at(b)}`, 404)
    await leads(editor, b, a)
    await remove(editor, a)
    await ask(editor, `GET ${at(b)}`, 404)
  })

  test('9.R4 another post gets an old slug only when somebody chooses it', async () => {
    const [ann, editor] = await cast('author', 'editor')
    const [first, now] = [unique(), unique()]
    await publish(editor, { slug: first })
    await change(editor, first, { slug: now })
    assert.equal((await write(ann, { title: first })).slug, `${first}-2`)
    await leads(null, first, now)
    const taker = await publish(ann, { slug: first })
    assert.equal((await ask(null, `GET ${at(first)}`, 200)).id, taker.id)
    // It is no address of the other post any more.
    await remove(editor, first)
    await ask(null, `GET ${at(first)}`, 404)
  })
})

suite('scheduled posts', () => {
  const soon = () => new Date(Date.now() + 3_600_000).toISOString()

  test('8.R1 a scheduled post needs a time in the future', async () => {
    const [ann] = await cast('author')
    const wanted = { title: 'x', status: 'scheduled' }
    for (const publish_at of [undefined, null, '2020-01-01T00:00:00Z', '2099-01-01T00:00:00', 'soon']) {
      await refuses(ann, 'POST /api/posts', { ...wanted, publish_at }, 'publish_at')
    }
    const post = await write(ann, { ...wanted, publish_at: '2099-01-02T03:04:05+08:00' })
    assert.equal(post.status, 'scheduled')
    assert.match(post.publish_at, /(Z|\+00:00)$/)
    assert.equal(Date.parse(post.publish_at), Date.UTC(2099, 0, 1, 19, 4, 5))
    assert.equal((await write(ann, { publish_at: soon() })).publish_at, null)
    const draft = await write(ann)
    await change(ann, draft.slug, { status: 'scheduled' }, 422)
    assert.equal((await change(ann, draft.slug, { status: 'scheduled', publish_at: soon() })).status, 'scheduled')
  })

  test('8.R4 another status before the time counts at once', async () => {
    const [ann, editor] = await cast('author', 'editor')
    for (const status of ['draft', 'published']) {
      const { slug } = await write(ann, { status: 'scheduled', publish_at: soon() })
      const post = await change(ann, slug, { status })
      assert.deepEqual(pick(post, 'status', 'publish_at'), { status, publish_at: null })
      if (status === 'draft') assert.equal(post.published_at, null)
      else assert.ok(Math.abs(new Date(post.published_at) - Date.now()) < 60_000)
      await ask(null, `GET ${at(slug)}`, status === 'draft' ? 404 : 200)
    }
    const { slug, published_at } = await publish(editor)
    await change(editor, slug, { status: 'scheduled', publish_at: soon() })
    await ask(null, `GET ${at(slug)}`, 404)
    assert.equal((await change(editor, slug, { status: 'published' })).published_at, published_at)
  })
})

suite('earlier versions', () => {
  const list = (who, slug, query = '') => ask(who, `GET ${at(slug)}/revisions${query}`, 200)

  test('8.R5 8.R7 every change of the text keeps the version before it', async () => {
    const [ann, editor] = await cast('author', 'editor')
    const post = await write(ann, { title: 'One', body: 'one' })
    const second = await change(editor, post.slug, { title: 'Two' })
    await change(ann, post.slug, { body: 'two' })
    // These are not changes of the text.
    await change(ann, post.slug, { title: 'Two', body: 'two' })
    await change(ann, post.slug, { tags: ['a'], slug: `${post.slug}-b` })
    const slug = `${post.slug}-b`
    const revisions = await list(ann, slug)
    assert.equal(revisions.total, 2)
    assert.deepEqual(revisions.items.map(({ id, ...revision }) => revision), [
      { title: 'Two', author: pick(editor, 'id', 'name'), created_at: second.updated_at },
      { title: 'One', author: pick(ann, 'id', 'name'), created_at: post.created_at },
    ])
    assert.deepEqual((await list(ann, slug, '?per_page=1&page=2')).items, [revisions.items[1]])
    const last = await ask(ann, `GET ${at(slug)}/revisions/${revisions.items[0].id}`, 200)
    assert.deepEqual(last, { ...revisions.items[0], body: 'one' })
    const other = await write(ann)
    await ask(ann, `GET ${at(other.slug)}/revisions/${last.id}`, 404)
  })

  test('8.R5 9.R5 who sees them', async () => {
    const [ann, editor, admin, member, other] = await cast('author', 'editor', 'admin', 'member', 'author2')
    const { slug } = await write(ann)
    await change(ann, slug, { body: 'x' })
    const [{ id }] = (await list(ann, slug)).items
    const all = async (who, status) => {
      await ask(who, `GET ${at(slug)}/revisions`, status)
      await ask(who, `GET ${at(slug)}/revisions/${id}`, status)
    }
    for (const who of [null, member, other]) await all(who, 404)
    await change(ann, slug, { status: 'published' })
    await all(null, 401)
    for (const who of [member, other]) await all(who, 403)
    for (const who of [ann, editor, admin]) await all(who, 200)
    // The author reads them, and only the others can bring one back.
    const tag = { 'If-Match': await etag(ann, slug) }
    await ask(ann, `POST ${at(slug)}/revisions/${id}/restore`, 403, undefined, tag)
    await ask(editor, `POST ${at(slug)}/revisions/${id}/restore`, 200, undefined, tag)
  })

  test('8.R6 an earlier version comes back', async () => {
    const [ann, editor] = await cast('author', 'editor')
    const { slug } = await write(ann, { title: 'One', body: 'one', tags: ['a'] })
    const before = await change(ann, slug, { title: 'Two', body: 'two', tags: ['b'] })
    const [{ id }] = (await list(ann, slug)).items
    const path = `POST ${at(slug)}/revisions/${id}/restore`
    await ask(editor, path, 428)
    await ask(editor, path, 412, undefined, { 'If-Match': '"x"' })
    const response = await send(editor, path, undefined, { 'If-Match': await etag(ann, slug) })
    const restored = is(response, 200)
    assert.deepEqual(restored, { ...before, title: 'One', body: 'one', html: restored.html, updated_at: restored.updated_at })
    assert.match(restored.html, /<p>one<\/p>/)
    assert.equal(response.headers.get('etag'), await etag(ann, slug))
    await change(ann, slug, { body: 'three' })
    const authors = (await list(ann, slug)).items.map(({ title, author }) => [title, author.id])
    assert.deepEqual(authors, [['One', editor.id], ['Two', ann.id], ['One', ann.id]])
  })

  test('8.R7 a post keeps the last 50', async () => {
    const [ann] = await cast('author')
    const { slug } = await write(ann, { title: '0' })
    let tag = await etag(ann, slug)
    for (let number = 1; number <= 52; number++) {
      const response = await send(ann, `PATCH ${at(slug)}`, { title: String(number) }, { 'If-Match': tag })
      is(response, 200)
      tag = response.headers.get('etag')
    }
    const { items, total } = await list(ann, slug, '?per_page=100')
    assert.deepEqual([total, items.length, items[0].title, items.at(-1).title], [50, 50, '51', '2'])
  })
})
