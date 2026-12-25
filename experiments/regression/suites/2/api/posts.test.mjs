import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { admin, change, is, people, person, publish, sleep, visitor, word, write } from '../lib.mjs'

const slugs = (list) => list.items.map(({ slug }) => slug)

describe('posts', { concurrency: 4 }, () => {
  test('3-R1 authors, editors, and admins create posts', async () => {
    const [member, author, editor] = await people('any member', 'author', 'any editor')
    is(await visitor.post('/posts', { title: 'A' }), 401, 'unauthorized')
    is(await member.post('/posts', { title: 'A' }), 403, 'forbidden')
    await write(editor)
    await write(await admin())
    const title = word()
    const response = await author.post('/posts', { title: ` ${title} `, body: 'Some *text*' })
    const { id, created_at, updated_at, html, ...rest } = is(response, 201)
    assert.deepEqual(rest, {
      title,
      slug: title,
      body: 'Some *text*',
      status: 'draft',
      author: { id: author.id, name: author.name },
      published_at: null,
      publish_at: null,
      categories: [],
      tags: [],
      cover: null,
      comment_count: 0,
    })
    assert.ok(Number.isInteger(id) && Date.parse(created_at) && Date.parse(updated_at))
    assert.match(html, /<p>Some <em>text<\/em><\/p>/)
    const { pathname } = new URL(response.headers.get('location'), 'http://x')
    assert.deepEqual(is(await author.get(pathname.replace('/api', '')), 200), response.body)
    const published = await publish(author)
    assert.equal(published.status, 'published')
    assert.ok(Math.abs(Date.parse(published.published_at) - Date.now()) < 60_000)
    for (const wrong of [{ title: ' ' }, { title: 'x'.repeat(201) }, {}, { title: 'A', status: 'gone' }])
      is(await author.post('/posts', wrong), 422)
    await write(author, { title: 'x'.repeat(200) })
  })

  test('3-R2 3-R3 slugs', async () => {
    const [author, w] = [await person('author'), word()]
    const made = {
      [`Hello, World! ${w}`]: `hello-world-${w}`,
      [`你好 世界 ${w}`]: `你好-世界-${w}`,
      [` --Ünï_çode  ٣ & ${w}?! `]: `ünï-çode-٣-${w}`,
    }
    for (const [title, slug] of Object.entries(made)) {
      assert.equal((await write(author, { title })).slug, slug)
      assert.equal(is(await author.get(`/posts/${encodeURIComponent(slug)}`), 200).title, title.trim())
    }
    for (const n of [2, 3])
      assert.equal((await write(author, { title: `Hello world ${w}` })).slug, `hello-world-${w}-${n}`)
    assert.match((await write(author, { title: '?!' })).slug, /^post(-\d+)?$/)
    assert.match((await write(author, { title: 'New' })).slug, /^new-\d+$/)
    const long = await Promise.all([1, 2].map(() => write(author, { title: `${w}${'x'.repeat(100)}` })))
    for (const { slug } of long) assert.ok(slug.startsWith(w) && slug.length <= 80)
    assert.ok(long.some(({ slug }) => slug.length === 80))

    // At the same moment.
    const same = await Promise.all([1, 2, 3, 4].map(() => write(author, { title: `Same ${w}` })))
    assert.deepEqual(same.map(({ slug }) => slug).sort(), ['', '-2', '-3', '-4'].map((n) => `same-${w}${n}`))

    const post = await write(author, { title: 'A', slug: `given-${w}` })
    assert.equal(post.slug, `given-${w}`)
    is(await author.post('/posts', { title: 'A', slug: post.slug }), 409, 'slug_taken')
    is(await author.patch(`/posts/${same[0].slug}`, { slug: post.slug }, same[0].etag), 409, 'slug_taken')
    for (const slug of ['', 'Upper', 'a b', 'a--b', '-a', 'a-', 'a/b', 'x'.repeat(81)])
      is(await author.post('/posts', { title: 'A', slug }), 422)
    assert.ok([409, 422].includes((await author.post('/posts', { title: 'A', slug: 'new' })).status))
    assert.equal((await change(author, post.slug, { title: 'Other' })).slug, post.slug)
  })

  test('3-R4 the HTML of a post is safe', async () => {
    const author = await person('author')
    const good = await write(author, { body: '# Head\n\n**bold** [link](https://example.com/)\n\n- item' })
    for (const part of [/<h1>Head<\/h1>/, /<strong>bold<\/strong>/, /<a [^>]*href="https:\/\/example.com\/"/, /<li>item<\/li>/])
      assert.match(good.html, part)
    const bodies = [
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '[x](javascript:alert(1))',
      '[x](JaVaScRiPt:alert(1))',
      '<a href="java&#10;script:alert(1)" onclick="alert(1)">x</a>',
      '<svg/onload=alert(1)>',
      '<iframe src="javascript:alert(1)"></iframe>',
      '![x](javascript:alert(1))',
    ]
    for (const body of bodies) {
      const { html } = await write(author, { body: `before\n\n${body}\n\nafter` })
      assert.match(html, /before[^]*after/)
      assert.doesNotMatch(html, /<script|<iframe|<[^>]*[\s/]on\w+\s*=|=\s*["']?\s*java[^"']*script:/i, body)
    }
  })

  test('3-R5 9-R3 lists', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'any member')
    const w = word()
    const title = (n) => ({ title: `${w} ${n}` })
    const early = await write(ann, title('a'))
    const [draft, other] = [await write(ann, title('b')), await write(bob, title('c'))]
    const posts = []
    for (const n of Array(20).keys()) posts.unshift((await publish(n % 2 ? ann : bob, title(n))).slug)
    await sleep(1100)
    await change(ann, early.slug, { status: 'published' })
    posts.unshift(early.slug)

    // The newest published_at counts, not the newest id.
    const list = is(await visitor.get(`/posts?q=${w}`), 200)
    assert.deepEqual([list.total, list.page, list.per_page], [21, 1, 20])
    assert.deepEqual(slugs(list), posts.slice(0, 20))
    assert.deepEqual(slugs(is(await visitor.get(`/posts?q=${w}&page=2`), 200)), posts.slice(20))
    const page = is(await visitor.get(`/posts?q=${w}&page=2&per_page=5`), 200)
    assert.deepEqual([slugs(page), page.total, page.per_page], [posts.slice(5, 10), 21, 5])
    assert.deepEqual(list.items[0], is(await visitor.get(`/posts/${early.slug}`), 200))
    for (const query of ['page=0', 'per_page=101', 'status=gone']) is(await ann.get(`/posts?${query}`), 422)

    const drafts = async (who, more = '') => slugs(is(await who.get(`/posts?status=draft&q=${w}${more}`), 200))
    assert.deepEqual(await drafts(ann), [draft.slug])
    assert.deepEqual(await drafts(bob), [other.slug])
    for (const all of [editor, await admin()])
      assert.deepEqual((await drafts(all)).sort(), [draft.slug, other.slug].sort())
    assert.deepEqual(await drafts(editor, '&mine=true'), [])
    is(await visitor.get('/posts?status=draft'), 401, 'unauthorized')
    is(await member.get('/posts?status=draft'), 403, 'forbidden')
    const mine = is(await ann.get(`/posts?q=${w}&mine=true`), 200)
    assert.equal(mine.total, 11)
    assert.ok(mine.items.every(({ author }) => author.id === ann.id))
  })

  test('3-R6 3-R7 9-R5 who reads, changes, and deletes a post', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'any member')
    const boss = await admin()
    const draft = await write(ann)
    for (const each of [visitor, member, bob]) is(await each.get(`/posts/${draft.slug}`), 404, 'not_found')
    for (const each of [member, bob]) {
      is(await each.patch(`/posts/${draft.slug}`, { title: 'X' }, draft.etag), 404, 'not_found')
      is(await each.delete(`/posts/${draft.slug}`, draft.etag), 404, 'not_found')
    }
    for (const each of [ann, editor, boss]) {
      is(await each.get(`/posts/${draft.slug}`), 200)
      const title = word()
      assert.equal((await change(each, draft.slug, { title })).title, title)
    }

    const { published_at } = await change(ann, draft.slug, { status: 'published' })
    const { etag } = await ann.get(`/posts/${draft.slug}`)
    // Also its author, now that it is published.
    for (const each of [member, bob, ann]) {
      is(await each.get(`/posts/${draft.slug}`), 200)
      is(await each.patch(`/posts/${draft.slug}`, { title: 'X' }, etag), 403, 'forbidden')
      is(await each.patch(`/posts/${draft.slug}`, { status: 'draft' }, etag), 403, 'forbidden')
      is(await each.delete(`/posts/${draft.slug}`, etag), 403, 'forbidden')
    }
    is(await visitor.patch(`/posts/${draft.slug}`, { title: 'X' }, etag), 401, 'unauthorized')
    is(await visitor.delete(`/posts/${draft.slug}`, etag), 401, 'unauthorized')

    const slug = word()
    const changed = await change(editor, draft.slug, { title: 'New title', body: 'New *body*', slug })
    assert.deepEqual([changed.title, changed.body, changed.slug], ['New title', 'New *body*', slug])
    assert.match(changed.html, /<em>body<\/em>/)
    await sleep(1100)
    const hidden = await change(editor, slug, { status: 'draft' })
    assert.deepEqual([hidden.status, hidden.published_at], ['draft', published_at])
    is(await visitor.get(`/posts/${slug}`), 404, 'not_found')
    // It is the author's again.
    assert.equal((await change(ann, slug, { status: 'published' })).published_at, published_at)
    is(await boss.delete(`/posts/${slug}`, (await boss.get(`/posts/${slug}`)).etag), 204)
    is(await editor.get(`/posts/${slug}`), 404, 'not_found')
    const own = await write(ann)
    is(await ann.delete(`/posts/${own.slug}`, own.etag), 204)
    is(await ann.get(`/posts/${own.slug}`), 404, 'not_found')
  })

  test('3-R8 nobody overwrites the work of another unseen', async () => {
    const [ann, editor] = await people('author', 'any editor')
    const post = await write(ann)
    const path = `/posts/${post.slug}`
    assert.ok(post.etag)
    assert.equal((await editor.get(path)).etag, post.etag)
    is(await ann.patch(path, { title: 'X' }), 428, 'precondition_required')
    is(await ann.delete(path), 428, 'precondition_required')
    const both = await Promise.all([ann, editor].map((each) => each.patch(path, { title: each.name }, post.etag)))
    const [won, lost] = both[0].status === 200 ? both : both.toReversed()
    is(won, 200)
    is(lost, 412, 'outdated')
    is(await ann.delete(path, post.etag), 412, 'outdated')
    const now = await ann.get(path)
    assert.deepEqual([now.body, now.etag], [won.body, won.etag])
    is(await ann.patch(path, { title: ' ' }, won.etag), 422)
    is(await ann.patch(path, { body: 'More' }, won.etag), 200)
  })

  test('9-R4 old addresses lead to the post', async () => {
    const [ann, editor] = await people('author', 'any editor')
    const [a, b, c] = [word(), word(), word()]
    const post = await publish(ann, { slug: a })
    await change(editor, a, { slug: b })
    await change(editor, b, { slug: c })
    const leads = async (from, to, who = visitor) => {
      const response = await who.get(`/posts/${from}`)
      assert.equal(response.status, 308, response.what)
      assert.equal(new URL(response.headers.get('location'), 'http://x').pathname, `/api/posts/${to}`)
    }
    await leads(a, c)
    await leads(b, c)
    const { etag } = await editor.get(`/posts/${c}`)
    is(await editor.patch(`/posts/${a}`, { title: 'X' }, etag), 404, 'not_found')
    is(await editor.delete(`/posts/${a}`, etag), 404, 'not_found')
    is(await editor.get(`/posts/${a}/revisions`), 404, 'not_found')
    is(await visitor.get(`/posts/${a}/comments`), 404, 'not_found')
    is(await ann.post(`/posts/${a}/comments`, { body: 'Hi' }), 404, 'not_found')

    // Only for people who may see the post.
    await change(editor, c, { status: 'draft' })
    is(await visitor.get(`/posts/${a}`), 404, 'not_found')
    await leads(a, c, ann)

    // A title does not take an old slug, a choice by hand does.
    assert.equal((await write(ann, { title: a })).slug, `${a}-2`)
    await leads(a, c, ann)
    const taker = await write(ann, { slug: a })
    assert.equal(is(await ann.get(`/posts/${a}`), 200).id, taker.id)
    await leads(b, c, ann)
    assert.equal(is(await ann.get(`/posts/${c}`), 200).id, post.id)
  })
})
