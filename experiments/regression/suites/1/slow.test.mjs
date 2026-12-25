// What only shows after some time. The tests wait at the same time, so the file takes a minute.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answer, ask, at, cast, change, etag, failsWith, giveAccess, image, is, pick, redeem, register, send, sleep, slugs, suite, tool, unique, write } from './lib.mjs'

suite('time', () => {
  test('8.R2 9.R5 a scheduled post is a draft until its time, and published from then on', async () => {
    const [ann, editor, other] = await cast('author', 'editor', 'author2')
    const [cover, category, app] = await Promise.all([
      image(ann),
      ask(editor, 'POST /api/categories', 201, { name: unique() }),
      register(),
    ])
    const { access_token } = await giveAccess(other, app)
    const [word, first] = [unique(), await write(editor, { status: 'published' })]
    const publish_at = new Date(Math.ceil(Date.now() / 1000) * 1000 + 15_000).toISOString()
    const fields = { status: 'scheduled', publish_at }
    const post = await write(ann, { ...fields, title: word, tags: [word], category_ids: [category.id], cover_id: cover.id })
    const old = `${word}-old`
    await change(editor, first.slug, { slug: old, ...fields }) // It was published before.
    const twins = [await write(ann, { ...fields, tags: [old] }), await write(ann, { ...fields, tags: [old] })]
    const tag = await etag(ann, post.slug)

    /** What everyone gets of it. */
    const seen = async () => ({
      found: slugs(await ask(null, `GET /api/posts?q=${word}`, 200)),
      ofCategory: slugs(await ask(null, `GET /api/posts?category=${category.slug}`, 200)),
      count: (await ask(null, 'GET /api/categories', 200)).find(({ id }) => id === category.id).post_count,
      tags: (await ask(null, 'GET /api/tags', 200)).filter(({ name }) => name === word),
      statuses: await Promise.all([
        send(null, `GET ${at(post.slug)}`),
        send(null, `GET ${at(post.slug)}/comments`),
        send(other, `POST ${at(post.slug)}/comments`, { body: 'x' }),
      ]).then((responses) => responses.map(({ status }) => status)),
      search: slugs(await tool(access_token, 'search_posts', { query: word })),
    })
    const before = await seen()
    await tool(access_token, 'get_post', { slug: post.slug }, 'not_found')
    assert.deepEqual(slugs(await ask(ann, `GET /api/posts?status=scheduled&q=${word}`, 200)), [word])
    assert.ok(Date.now() < Date.parse(publish_at), 'the site was too slow for this test')
    assert.deepEqual(before, { found: [], ofCategory: [], count: 0, tags: [], statuses: [404, 404, 404], search: [] })

    await sleep(Date.parse(publish_at) - Date.now() + 1000)
    assert.deepEqual(await seen(), { found: [word], ofCategory: [word], count: 1, tags: [{ name: word, post_count: 1 }], statuses: [200, 200, 201], search: [word] })
    const now = await ask(null, `GET ${at(post.slug)}`, 200)
    assert.deepEqual(pick(now, 'status', 'publish_at', 'cover'), { status: 'published', publish_at: null, cover: post.cover })
    assert.equal(Date.parse(now.published_at), Date.parse(publish_at))
    assert.deepEqual(await tool(access_token, 'get_post', { slug: post.slug }), now)
    assert.deepEqual(slugs(await ask(ann, `GET /api/posts?status=scheduled&q=${word}`, 200)), [])
    assert.equal((await ask(null, `GET ${at(old)}`, 200)).published_at, first.published_at)
    // Of the same time, the highest id is first (3.R5).
    assert.deepEqual(slugs(await ask(null, `GET /api/posts?tag=${old}`, 200)), [twins[1].slug, twins[0].slug])
    // It belongs to the editors now, and the ETag from before still counts.
    await ask(ann, `PATCH ${at(post.slug)}`, 403, { title: 'x' }, { 'If-Match': tag })
    await ask(ann, `DELETE ${at(post.slug)}`, 403, undefined, { 'If-Match': tag })
    await ask(editor, `PATCH ${at(post.slug)}`, 200, { title: 'x' }, { 'If-Match': tag })
  })

  test('5.R8 at most five comments in a minute', async () => {
    const [ann, editor] = await cast('author3', 'editor')
    const posts = [await write(editor, { status: 'published' }), await write(editor, { status: 'published' })]
    const comment = (number) => send(ann, `POST ${at(posts[number % 2].slug)}/comments`, { body: 'Hello' })
    const answers = await Promise.all([0, 1, 2, 3, 4, 5].map(comment))
    const refused = answers.filter(({ status }) => status !== 201)
    assert.equal(refused.length, 1)
    is(refused[0], 429, 'too_many_comments')
    await ask(ann, `DELETE /api/comments/${answers.find(({ status }) => status === 201).body.id}`, 204)
    const again = await comment(0)
    is(again, 429, 'too_many_comments')
    const seconds = Number(again.headers.get('retry-after'))
    assert.ok(Number.isInteger(seconds) && seconds > 40 && seconds <= 60, `Retry-After: ${seconds}`)
    await sleep((seconds - 5) * 1000)
    is(await comment(0), 429, 'too_many_comments')
    await sleep(5500)
    is(await comment(0), 201)
  })

  test('7.R9 a code works for 60 seconds', async () => {
    const [ann] = await cast('author2')
    const app = await register()
    const [early, late] = [await answer(ann, app), await answer(ann, app)]
    await sleep(50_000)
    is(await redeem(app, early.code), 200)
    await sleep(11_000)
    failsWith(await redeem(app, late.code), 'invalid_grant')
  })
})
