import { test } from 'node:test'

import * as lib from '../lib.mjs'
import { png } from '../images.mjs'

const { assert, edit, ids, invalid, ok, people, publish } = lib
const { refused, send, titles, together, unique, write } = lib

const add = (as, json) => ok(201, 'POST /api/categories', { as, json })
const patch = ({ id }, as, json) => [`PATCH /api/categories/${id}`, { as, json }]
const find = async ({ id }) => (await ok(200, 'GET /api/categories')).find((c) => c.id === id)

together('spec 4: categories, tags, and search', () => {
  test('4-R1 creating categories', async () => {
    const [ann, editor] = await people('author', 'editor')
    const name = unique()
    const b = await add(editor, { name: ` ${name} B ` })
    const { id, ...rest } = b
    assert.deepEqual(rest, { name: `${name} B`, slug: `${name}-b`, parent_id: null, post_count: 0 })
    const a = await add(editor, { name: `${name} A`, slug: `z-${name}`, parent_id: id })
    assert.deepEqual([a.slug, a.parent_id], [`z-${name}`, id])
    assert.equal((await add(editor, { name: `${name}-b` })).slug, `${name}-b-2`)
    const listed = await ok(200, 'GET /api/categories')
    assert.deepEqual(ids(listed.filter((c) => c.name.startsWith(`${name} `))), [a.id, id])

    const create = (json, as = editor) => ['POST /api/categories', { as, json }]
    await refused(409, 'slug_taken', ...create({ name, slug: b.slug }))
    for (const json of [
      { name: ' ' },
      { name: 'x'.repeat(81) },
      { name, slug: 'A b' },
      { name, slug: '' },
      { name, parent_id: 999999999 },
    ])
      await invalid(...create(json))
    await refused(403, 'forbidden', ...create({ name }, ann))
    await refused(401, 'unauthorized', 'POST /api/categories', { json: { name } })
    await refused(403, 'forbidden', ...patch(b, ann, { name }))
    await refused(403, 'forbidden', `DELETE /api/categories/${id}`, { as: ann })
  })

  test('4-R2 changing categories, without circles', async () => {
    const [editor] = await people('editor')
    const name = unique()
    const top = await add(editor, { name })
    const middle = await add(editor, { name, parent_id: top.id })
    const low = await add(editor, { name, parent_id: middle.id })
    for (const parent of [top, middle, low])
      await refused(409, 'category_cycle', ...patch(top, editor, { parent_id: parent.id }))
    await invalid(...patch(top, editor, { parent_id: 999999999 }))
    const change = { name: 'Moved', slug: `${name}-moved`, parent_id: null }
    await ok(200, ...patch(low, editor, change))
    assert.deepEqual(await find(low), { id: low.id, ...change, post_count: 0 })
    await refused(409, 'slug_taken', ...patch(low, editor, { slug: top.slug }))

    const race = await Promise.all([
      send(...patch(low, editor, { parent_id: top.id })),
      send(...patch(top, editor, { parent_id: low.id })),
    ])
    assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409])
  })

  test('4-R3 deleting a category', async () => {
    const [editor] = await people('editor')
    const top = await add(editor, { name: unique() })
    const middle = await add(editor, { name: unique(), parent_id: top.id })
    const low = await add(editor, { name: unique(), parent_id: middle.id })
    const post = await publish(editor, { category_ids: [middle.id, low.id] })
    await ok(204, `DELETE /api/categories/${middle.id}`, { as: editor })
    assert.equal(await find(middle), undefined)
    assert.equal((await find(low)).parent_id, top.id)
    assert.deepEqual(ids((await lib.read(undefined, post)).categories), [low.id])
    await ok(204, `DELETE /api/categories/${top.id}`, { as: editor })
    assert.equal((await find(low)).parent_id, null)
  })

  test('4-R4 categories and tags of a post', async () => {
    const [editor] = await people('editor')
    const word = unique()
    const b = await add(editor, { name: `${word} b` })
    const a = await add(editor, { name: `${word} a` })
    const post = await write(editor, { category_ids: [b.id, a.id], tags: [' Vue ', 'vue', 'API'] })
    const shown = [a, b].map(({ id, name, slug }) => ({ id, name, slug }))
    assert.deepEqual([post.categories, post.tags], [shown, ['api', 'vue']])
    const kept = await edit(editor, post, { title: 'Other' })
    assert.deepEqual([kept.categories, kept.tags], [shown, ['api', 'vue']])
    const changed = await edit(editor, kept, { category_ids: [b.id], tags: ['中文', 'x y'] })
    assert.deepEqual([ids(changed.categories), changed.tags], [[b.id], ['x y', '中文']])
    const none = await edit(editor, changed, { category_ids: [], tags: [] })
    assert.deepEqual([none.categories, none.tags], [[], []])

    const twenty = Array.from({ length: 20 }, (_, n) => `${n + 10}`.padStart(40, 'x'))
    assert.deepEqual((await write(editor, { tags: twenty })).tags, twenty)
    for (const wrong of [
      { category_ids: [999999999] },
      { tags: ['a,b'] },
      { tags: [' '] },
      { tags: ['x'.repeat(41)] },
      { tags: [...twenty, 'one more'] },
    ])
      await invalid('POST /api/posts', { as: editor, json: { title: 'x', ...wrong } })
  })

  test('4-R5 filters of the list, together and with pages', async () => {
    const [editor] = await people('editor')
    const word = unique()
    const top = await add(editor, { name: unique() })
    const middle = await add(editor, { name: unique(), parent_id: top.id })
    const low = await add(editor, { name: unique(), parent_id: middle.id })
    await publish(editor, { title: 'one', category_ids: [top.id, low.id], tags: [word] })
    await publish(editor, { title: 'two', category_ids: [low.id], tags: [word], body: word })
    await publish(editor, { title: 'three', category_ids: [middle.id], body: word })
    await write(editor, { title: 'draft', category_ids: [low.id], tags: [word], body: word })
    const found = {
      [`category=${top.slug}`]: ['three', 'two', 'one'],
      [`category=${low.slug}`]: ['two', 'one'],
      [`tag=${word}`]: ['two', 'one'],
      [`tag=${word.toUpperCase()}`]: ['two', 'one'],
      [`category=${top.slug}&q=`]: ['three', 'two', 'one'],
      [`category=${top.slug}&q=${word}`]: ['three', 'two'],
      [`category=${top.slug}&tag=${word}&q=${word}`]: ['two'],
      [`category=${middle.slug}&q=nothing-${word}`]: [],
      [`category=no-${word}`]: [],
      [`tag=no-${word}`]: [],
    }
    for (const [query, expected] of Object.entries(found))
      assert.deepEqual(await titles(`/api/posts?${query}`), expected, query)
    const page = await ok(200, `GET /api/posts?category=${top.slug}&per_page=2&page=2`)
    assert.deepEqual([page.total, page.items.map(({ title }) => title)], [3, ['one']])
  })

  test('4-R6 search', async () => {
    const [author] = await people('author')
    const word = unique()
    const texts = [`100% a_b c\\d`, '100 days aXb cd', 'Ärger im Büro']
    for (const text of texts) await publish(author, { title: `${word} x`, body: text })
    const found = {
      '100%': [0],
      100: [1, 0],
      a_b: [0],
      'c\\d': [0],
      'DAYS axb': [1],
      'ay x': [1],
      'days büro': [],
      BÜRO: [2],
    }
    for (const [q, expected] of Object.entries(found)) {
      const query = encodeURIComponent(`${q} ${word.slice(2).toUpperCase()}`)
      const { items } = await ok(200, `GET /api/posts?q=${query}`)
      assert.deepEqual(items.map(({ body }) => texts.indexOf(body)), expected, q)
    }
  })

  test('4-R7, 4-R8 counts of published posts', async () => {
    const [editor] = await people('editor')
    const word = unique()
    const top = await add(editor, { name: unique() })
    const low = await add(editor, { name: unique(), parent_id: top.id })
    const tags = [`${word}-b`, `${word}-a`]
    const first = await publish(editor, { category_ids: [low.id], tags })
    await publish(editor, { category_ids: [top.id, low.id], tags: [...tags, `${word}-c`, word] })
    await publish(editor, { tags: [`${word}-c`, `${word}-c2`] })
    await publish(editor, { tags: [`${word}-c`] })
    await write(editor, { category_ids: [low.id, top.id], tags: [...tags, `${word}-draft`] })
    const counts = async () => [(await find(top)).post_count, (await find(low)).post_count]
    const listed = async () => {
      const list = await ok(200, 'GET /api/tags')
      const numbers = list.map(({ post_count }) => post_count)
      assert.deepEqual(numbers, numbers.toSorted((a, b) => b - a))
      return list.filter(({ name }) => name.startsWith(word)).map((t) => [t.name, t.post_count])
    }
    assert.deepEqual(await counts(), [1, 2])
    assert.deepEqual(await listed(), [
      [`${word}-c`, 3],
      [`${word}-a`, 2],
      [`${word}-b`, 2],
      [word, 1],
      [`${word}-c2`, 1],
    ])
    await edit(editor, first, { status: 'draft' })
    assert.deepEqual(await counts(), [1, 1])
    assert.equal(Object.fromEntries(await listed())[`${word}-a`], 1)
  })

  test('9-R8 a post in a list is the same as by itself', async () => {
    const [ann, editor] = await people('author', 'editor')
    const word = unique()
    const category = await add(editor, { name: word })
    const { id } = await ok(201, 'POST /api/media', lib.upload(ann, png(2, 1)))
    for (const [as, extra] of [
      [ann, { category_ids: [category.id], tags: ['b', 'a'], cover_id: id }],
      [editor, { tags: ['c'] }],
      [ann, {}],
    ]) {
      const post = await publish(as, { title: word, body: '*x*', ...extra })
      if (extra.tags) await lib.comment(as, post)
    }
    const list = await lib.all(`/api/posts?q=${word}`)
    assert.equal(list.length, 3)
    for (const item of list) assert.deepEqual(item, await ok(200, `GET ${lib.url(item)}`))
    assert.deepEqual(list.map((post) => post.comment_count), [0, 1, 1])
  })
})
