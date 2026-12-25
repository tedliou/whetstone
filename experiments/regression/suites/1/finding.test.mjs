import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, cast, change, ids, pick, publish, refuses, remove, suite, unique, write } from './lib.mjs'

const create = async (fields = {}) => {
  const [editor] = await cast('editor')
  return ask(editor, 'POST /api/categories', 201, { name: unique('Category '), ...fields })
}
/** Those of the list with these ids, in its order. */
const listed = async (...wanted) => (await ask(null, 'GET /api/categories', 200)).filter(({ id }) => wanted.includes(id))
const found = async (query) => ids(await ask(null, `GET /api/posts?${new URLSearchParams(query)}`, 200))

suite('categories', () => {
  test('4.R1 editors make them, and everyone sees them by name', async () => {
    const [ann, editor, admin, member] = await cast('author', 'editor', 'admin', 'member')
    const name = unique()
    for (const [who, status] of [[null, 401], [member, 403], [ann, 403]]) {
      await ask(who, 'POST /api/categories', status, { name })
    }
    const last = await ask(admin, 'POST /api/categories', 201, { name: ` ${name} z ` })
    assert.deepEqual(last, { id: last.id, name: `${name} z`, slug: `${name}-z`, parent_id: null, post_count: 0 })
    const first = await create({ name: `${name} a`, parent_id: last.id, slug: unique() })
    assert.equal(first.parent_id, last.id)
    assert.deepEqual(await listed(last.id, first.id), [first, last])
    for (const [who, status] of [[null, 401], [member, 403], [ann, 403]]) {
      await ask(who, `PATCH /api/categories/${last.id}`, status, { name })
      await ask(who, `DELETE /api/categories/${last.id}`, status)
    }
    assert.equal((await create({ name: `${name} z` })).slug, `${name}-z-2`)
    await ask(editor, 'POST /api/categories', '409 slug_taken', { name, slug: last.slug })
    for (const wrong of [{ name: ' ' }, { name: 'x'.repeat(81) }, { slug: '' }, { slug: 'A b' }, { parent_id: 999999999 }]) {
      await refuses(editor, 'POST /api/categories', { name, ...wrong }, Object.keys(wrong)[0])
    }
    // A post may have the slug of a category.
    assert.equal((await write(ann, { slug: last.slug })).slug, last.slug)
  })

  test('4.R2 a category changes, but never ends up under itself', async () => {
    const [editor] = await cast('editor')
    const top = await create()
    const middle = await create({ parent_id: top.id })
    const low = await create({ parent_id: middle.id })
    const patch = (which, fields, status = 200) => ask(editor, `PATCH /api/categories/${which.id}`, status, fields)
    for (const parent of [top, middle, low]) await patch(top, { parent_id: parent.id }, '409 category_cycle')
    await patch(top, { parent_id: 999999999 }, 422)
    await patch(top, { slug: low.slug }, '409 slug_taken')
    const fields = { name: unique('New '), slug: unique(), parent_id: top.id }
    assert.deepEqual(await patch(low, fields), { ...low, ...fields })
    assert.equal((await patch(low, { parent_id: null })).parent_id, null)
    assert.equal((await patch(low, { name: unique() })).slug, fields.slug)
    assert.equal((await patch(top, { parent_id: low.id })).parent_id, low.id)
    await ask(editor, 'PATCH /api/categories/999999999', 404, { name: 'x' })
  })

  test('4.R3 the children of a deleted one move up, and its posts stay', async () => {
    const [editor] = await cast('editor')
    const top = await create()
    const middle = await create({ parent_id: top.id })
    const low = await create({ parent_id: middle.id })
    const post = await publish(editor, { category_ids: [middle.id, low.id] })
    await ask(editor, `DELETE /api/categories/${middle.id}`, 204)
    assert.deepEqual((await listed(top.id, middle.id, low.id)).map(({ id }) => id).sort(), [top.id, low.id].sort())
    assert.equal((await listed(low.id))[0].parent_id, top.id)
    const { categories } = await ask(null, `GET /api/posts/${post.slug}`, 200)
    assert.deepEqual(categories, [pick(low, 'id', 'name', 'slug')])
    await ask(editor, `DELETE /api/categories/${top.id}`, 204)
    assert.equal((await listed(low.id))[0].parent_id, null)
  })

  test('4.R7 a category counts its own published posts', async () => {
    const [editor] = await cast('editor')
    const top = await create()
    const low = await create({ parent_id: top.id })
    const counts = async () => [(await listed(top.id))[0].post_count, (await listed(low.id))[0].post_count]
    const post = await publish(editor, { category_ids: [low.id] })
    await publish(editor, { category_ids: [low.id, top.id] })
    await write(editor, { category_ids: [low.id, top.id] })
    assert.deepEqual(await counts(), [1, 2])
    await change(editor, post.slug, { status: 'draft' })
    assert.deepEqual(await counts(), [1, 1])
  })
})

suite('tags and search', () => {
  test('4.R4 a post has categories and tags, by name', async () => {
    const [ann] = await cast('author')
    const [z, a] = [await create({ name: unique('z') }), await create({ name: unique('a') })]
    const post = await write(ann, { category_ids: [z.id, a.id], tags: [' Vue ', 'vue', 'API'] })
    assert.deepEqual(post.categories, [a, z].map((each) => pick(each, 'id', 'name', 'slug')))
    assert.deepEqual(post.tags, ['api', 'vue'])
    // Another change leaves them.
    const kept = await change(ann, post.slug, { title: 'x' })
    assert.deepEqual(pick(kept, 'categories', 'tags'), pick(post, 'categories', 'tags'))
    const changed = await change(ann, post.slug, { category_ids: [z.id], tags: ['b'] })
    assert.deepEqual([changed.categories.length, changed.categories[0].id, changed.tags], [1, z.id, ['b']])
    assert.deepEqual(pick(await change(ann, post.slug, { category_ids: [], tags: [] }), 'categories', 'tags'), { categories: [], tags: [] })
    await refuses(ann, 'POST /api/posts', { title: 'x', category_ids: [a.id, 999999999] }, 'category_ids')
    const many = Array.from({ length: 20 }, (_, number) => `tag ${number}`)
    for (const tags of [['a,b'], [' '], ['x'.repeat(41)], [...many, 'more']]) {
      await refuses(ann, 'POST /api/posts', { title: 'x', tags }, 'tags')
    }
    assert.equal((await write(ann, { tags: many })).tags.length, 20)
    assert.deepEqual((await write(ann, { tags: ['x'.repeat(40)] })).tags, ['x'.repeat(40)])
  })

  test('4.R5 4.R6 posts are found by category, tag, and words', async () => {
    const [ann] = await cast('author')
    const top = await create()
    const low = await create({ parent_id: await create({ parent_id: top.id }).then(({ id }) => id) })
    const [tag, word] = [unique('Tag'), unique('w')]
    const one = await publish(ann, { title: `Apples ${word}`, body: 'and Pears', category_ids: [low.id], tags: [tag] })
    const two = await publish(ann, { title: `Pears`, body: `no other ${word}`, category_ids: [top.id, low.id] })
    const three = await publish(ann, { title: word.toUpperCase(), tags: [tag, 'other'] })
    await write(ann, { title: `Apples ${word}`, category_ids: [low.id], tags: [tag] })
    for (const [query, posts] of [
      [{ category: top.slug }, [two, one]],
      [{ category: low.slug }, [two, one]],
      [{ tag: tag.toUpperCase() }, [three, one]],
      [{ category: top.slug, tag }, [one]],
      [{ category: top.slug, tag, q: 'apple' }, [one]],
      [{ category: top.slug, q: 'other' }, [two]],
      [{ category: unique() }, []],
      [{ tag: unique() }, []],
      [{ q: word.toUpperCase() }, [three, two, one]],
      [{ q: word.slice(2) }, [three, two, one]],
      [{ q: `EAR ${word}` }, [two, one]],
      [{ q: `${word} pple ears` }, [one]],
      [{ q: `${word} cherries` }, []],
      [{ tag, q: '' }, [three, one]],
      [{ q: word, per_page: 2, page: 2 }, [one]],
    ]) {
      assert.deepEqual(await found(query), posts.map(({ id }) => id), JSON.stringify(query))
    }
  })

  test('4.R6 %, _, and \\ are ordinary characters', async () => {
    const [ann] = await cast('author')
    const tag = unique()
    const titles = ['100 days', '100% sure', 'a_b', 'axb', 'c\\d', 'cd']
    const posts = {}
    for (const title of titles) posts[title] = (await publish(ann, { title, tags: [tag] })).id
    for (const [q, title] of [['100%', '100% sure'], ['a_b', 'a_b'], ['c\\d', 'c\\d'], ['%', '100% sure'], ['_', 'a_b'], ['\\', 'c\\d']]) {
      assert.deepEqual(await found({ tag, q }), [posts[title]], q)
    }
  })

  test('4.R8 the tags of published posts, the most used first', async () => {
    const [editor] = await cast('editor')
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(unique)
    await publish(editor, { tags: [a, b, c] })
    const { slug } = await publish(editor, { tags: [c] })
    await write(editor, { tags: [a, d] })
    const tags = async () => (await ask(null, 'GET /api/tags', 200)).filter(({ name }) => [a, b, c, d].includes(name))
    assert.deepEqual(await tags(), [{ name: c, post_count: 2 }, { name: a, post_count: 1 }, { name: b, post_count: 1 }])
    await remove(editor, slug)
    assert.deepEqual((await tags()).map(({ name }) => name), [a, b, c])
  })
})
