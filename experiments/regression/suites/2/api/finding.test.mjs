import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { admin, change, is, people, person, publish, visitor, word, write } from '../lib.mjs'

const make = async (editor, fields) => is(await editor.post('/categories', fields), 201)
const all = async () => is(await visitor.get('/categories'), 200)
const found = async (query) =>
  is(await visitor.get(`/posts?${new URLSearchParams(query)}`), 200).items.map(({ id }) => id)

describe('categories, tags, and search', { concurrency: 4 }, () => {
  test('4-R1 categories are created', async () => {
    const [editor, author] = await people('any editor', 'any author')
    const w = word()
    is(await visitor.post('/categories', { name: w }), 401, 'unauthorized')
    is(await author.post('/categories', { name: w }), 403, 'forbidden')
    const { id, ...parent } = await make(editor, { name: ` ${w} Böoks & more ` })
    assert.deepEqual(parent, { name: `${w} Böoks & more`, slug: `${w}-böoks-more`, parent_id: null, post_count: 0 })
    const c = await make(await admin(), { name: `${w} c`, slug: `${w}-x`, parent_id: id })
    assert.deepEqual([c.slug, c.parent_id], [`${w}-x`, id])
    const a = await make(editor, { name: `${w} a` })
    assert.equal((await make(editor, { name: `${w} a` })).slug, `${w}-a-2`)
    is(await editor.post('/categories', { name: 'A', slug: c.slug }), 409, 'slug_taken')
    // A post may have the slug of a category.
    await write(editor, { slug: c.slug })
    for (const wrong of [{ name: ' ' }, { name: 'x'.repeat(81) }, { slug: '' }, { slug: 'A b' }, { parent_id: 999999999 }])
      is(await editor.post('/categories', { name: 'A', ...wrong }), 422)
    const own = (await all()).filter(({ name }) => name.startsWith(w))
    assert.deepEqual(own.map(({ name }) => name.slice(w.length + 1)), ['a', 'a', 'Böoks & more', 'c'])
    assert.ok(own.some((each) => each.id === a.id))
  })

  test('4-R2 4-R3 categories are changed and deleted', async () => {
    const [editor, author] = await people('any editor', 'any author')
    const w = word()
    const a = await make(editor, { name: `${w} a` })
    const b = await make(editor, { name: `${w} b`, parent_id: a.id })
    const c = await make(editor, { name: `${w} c`, parent_id: b.id })
    is(await author.patch(`/categories/${a.id}`, { name: 'X' }), 403, 'forbidden')
    is(await author.delete(`/categories/${a.id}`), 403, 'forbidden')
    for (const parent_id of [a.id, b.id, c.id])
      is(await editor.patch(`/categories/${a.id}`, { parent_id }), 409, 'category_cycle')
    is(await editor.patch(`/categories/${a.id}`, { parent_id: 999999999 }), 422)
    is(await editor.patch(`/categories/${c.id}`, { slug: a.slug }), 409, 'slug_taken')
    const renamed = is(await editor.patch(`/categories/${b.id}`, { name: `${w} B`, slug: `${w}-new` }), 200)
    assert.deepEqual(renamed, { ...b, name: `${w} B`, slug: `${w}-new` })
    is(await editor.patch('/categories/999999999', { name: 'X' }), 404, 'not_found')

    const post = await publish(editor, { category_ids: [a.id, b.id] })
    is(await editor.delete(`/categories/${b.id}`), 204)
    const left = (await all()).filter(({ name }) => name.startsWith(w))
    assert.deepEqual(left.map(({ id, parent_id }) => [id, parent_id]), [[a.id, null], [c.id, a.id]])
    const { categories } = is(await visitor.get(`/posts/${post.slug}`), 200)
    assert.deepEqual(categories, [{ id: a.id, name: a.name, slug: a.slug }])
    assert.equal(is(await editor.patch(`/categories/${c.id}`, { parent_id: null }), 200).parent_id, null)
  })

  test('4-R4 a post has categories and tags', async () => {
    const [editor] = await people('any editor')
    const w = word()
    const [b, a] = [await make(editor, { name: `${w} b` }), await make(editor, { name: `${w} a` })]
    const post = await write(editor, { category_ids: [b.id, a.id], tags: [' Vue ', 'vue', 'API'] })
    const view = ({ id, name, slug }) => ({ id, name, slug })
    assert.deepEqual([post.categories, post.tags], [[view(a), view(b)], ['api', 'vue']])
    const kept = await change(editor, post.slug, { title: 'X' })
    assert.deepEqual([kept.categories, kept.tags], [post.categories, post.tags])
    const less = await change(editor, post.slug, { category_ids: [b.id], tags: ['x'.repeat(40)] })
    assert.deepEqual([less.categories, less.tags], [[view(b)], ['x'.repeat(40)]])
    const many = (count) => Array.from({ length: count }, (_, n) => `t${n}`)
    assert.equal((await change(editor, post.slug, { tags: many(20) })).tags.length, 20)
    for (const tags of [many(21), ['a,b'], [' '], ['x'.repeat(41)]])
      is(await editor.post('/posts', { title: 'A', tags }), 422)
    is(await editor.post('/posts', { title: 'A', category_ids: [999999999] }), 422)
  })

  test('4-R5 4-R7 4-R8 posts by category and tag, and how many there are', async () => {
    const [editor] = await people('any editor')
    const w = word()
    const a = await make(editor, { name: `${w} a` })
    const b = await make(editor, { name: `${w} b`, parent_id: a.id })
    const c = await make(editor, { name: `${w} c`, parent_id: b.id })
    const [t, u] = [`${w} t`, `${w} s`]
    const one = await publish(editor, { category_ids: [a.id], tags: [t], body: 'red apple' })
    const two = await publish(editor, { category_ids: [c.id], tags: [t, u], body: 'green apple' })
    const three = await publish(editor, { category_ids: [b.id, c.id], tags: [`${w} r`] })
    await write(editor, { category_ids: [a.id], tags: [t] })
    assert.deepEqual(await found({ category: a.slug }), [three.id, two.id, one.id])
    assert.deepEqual(await found({ category: b.slug }), [three.id, two.id])
    assert.deepEqual(await found({ tag: t.toUpperCase() }), [two.id, one.id])
    assert.deepEqual(await found({ tag: t, q: '' }), [two.id, one.id])
    assert.deepEqual(await found({ category: b.slug, tag: t }), [two.id])
    assert.deepEqual(await found({ category: a.slug, tag: t, q: 'red' }), [one.id])
    assert.deepEqual(await found({ category: a.slug, q: 'apple', per_page: 1, page: 2 }), [one.id])
    const { items } = is(await visitor.get(`/posts?category=${b.slug}`), 200)
    const single = async ({ slug }) => is(await visitor.get(`/posts/${slug}`), 200)
    assert.deepEqual(items, await Promise.all([three, two].map(single)))
    for (const none of [{ category: word() }, { tag: word() }, { category: b.slug, q: 'red' }])
      assert.deepEqual(await found(none), [])

    const counts = Object.fromEntries((await all()).map(({ id, post_count }) => [id, post_count]))
    assert.deepEqual([counts[a.id], counts[b.id], counts[c.id]], [1, 1, 2])
    const tags = is(await visitor.get('/tags'), 200)
    const own = tags.filter(({ name }) => name.startsWith(w))
    assert.deepEqual(own, [
      { name: t, post_count: 2 },
      { name: `${w} r`, post_count: 1 },
      { name: u, post_count: 1 },
    ])
    assert.ok(tags.every(({ post_count }, n) => !n || post_count <= tags[n - 1].post_count))
  })

  test('4-R6 search', async () => {
    const author = await person('author')
    const w = word()
    const text = { 'Alpha Beta': 'gamma', '100% sure': 'x', '100 days': 'x', a_b: 'x', acb: 'x', 'c\\d': 'x', cd: 'x', Äpfel: 'x' }
    const ids = {}
    for (const [title, body] of Object.entries(text))
      ids[title] = (await publish(author, { title: `${w} ${title}`, body })).id
    const cases = {
      'beta ALPHA': ['Alpha Beta'],
      'GAM alph': ['Alpha Beta'],
      'lph  mm': ['Alpha Beta'],
      'alpha delta': [],
      '100%': ['100% sure'],
      100: ['100 days', '100% sure'],
      a_b: ['a_b'],
      'c\\d': ['c\\d'],
      äPFEL: ['Äpfel'],
    }
    for (const [q, titles] of Object.entries(cases))
      assert.deepEqual(await found({ q: `${w} ${q}` }), titles.map((title) => ids[title]), q)
  })
})
