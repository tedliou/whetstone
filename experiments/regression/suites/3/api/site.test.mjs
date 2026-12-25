import { test } from 'node:test'

import { admin, assert, invalid, ok, people, refused, send, together } from '../lib.mjs'

together('spec 1: the site', () => {
  test('1-R1 every path outside /api/ is the web app', async () => {
    const home = await send('GET /')
    assert.match(home.type, /^text\/html/)
    for (const path of ['/some/page', '/posts/x', '/admin/posts', '/oauth/authorize'])
      assert.deepEqual((await send(`GET ${path}`)).body, home.body)
  })

  test('1-R2 health', async () => {
    assert.deepEqual(await ok(200, 'GET /api/health'), { status: 'ok' })
  })

  test('1-R3 the backend describes itself', async () => {
    const { openapi, paths } = await ok(200, 'GET /api/openapi.json')
    assert.match(openapi, /^3\./)
    for (const path of ['health', 'users', 'sessions', 'posts', 'categories', 'comments', 'media'])
      assert.ok(paths[`/api/${path}`], path)
  })

  test('1-R7 errors are problems', async () => {
    await refused(404, 'not_found', 'GET /api/nothing')
    await refused(404, 'not_found', 'GET /api/posts/no-such-post')
    const { body } = await invalid('POST /api/users', { json: { email: 'x@example.com' } })
    assert.deepEqual(body.errors.map(({ field }) => field).sort(), ['name', 'password'])
    assert.ok(body.errors.every(({ message }) => message))
  })

  test('2-R8, 9-R3 lists have 20 items on a page, and at most 100', async () => {
    const as = await admin()
    const [author] = await people('author')
    const { slug } = await ok(201, 'POST /api/posts', {
      as: author,
      json: { title: 'A page', status: 'published' },
    })
    for (const path of [
      '/api/users',
      '/api/posts',
      '/api/media',
      '/api/comments',
      `/api/posts/${slug}/comments`,
      `/api/posts/${slug}/revisions`,
    ]) {
      const list = await ok(200, `GET ${path}`, { as })
      assert.deepEqual(Object.keys(list).sort(), ['items', 'page', 'per_page', 'total'])
      assert.deepEqual([list.page, list.per_page], [1, 20])
      assert.equal(list.items.length, Math.min(list.total, 20))
      assert.equal((await ok(200, `GET ${path}?per_page=100`, { as })).per_page, 100)
      for (const query of ['per_page=101', 'per_page=0', 'page=0'])
        await invalid(`GET ${path}?${query}`, { as })
    }
    const [first, second] = (await ok(200, 'GET /api/users?per_page=2', { as })).items
    const { items, page } = await ok(200, 'GET /api/users?per_page=1&page=2', { as })
    assert.deepEqual([items, page], [[second], 2])
    assert.ok(first.id < second.id)
  })
})
