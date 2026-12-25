import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GIF, JPEG, WEBP, ask, at, cast, change, ids, image, is, person, pick, png, publish, refuses, suite, upload, write } from './lib.mjs'

/** The file at a path, with its bytes. */
async function file(path) {
  const response = await fetch(new URL(path, process.env.BASE))
  return { status: response.status, headers: response.headers, data: Buffer.from(await response.arrayBuffer()) }
}

suite('images', () => {
  test('6.R1 6.R2 who uploads an image, and what they get', async () => {
    const [ann, editor, admin, member] = await cast('author', 'editor', 'admin', 'member')
    is(await upload(null), 401)
    is(await upload(member), 403)
    for (const who of [editor, admin]) assert.equal((await image(who)).author.id, who.id)
    for (const [data, content_type, width, height] of [[png(), 'image/png', 60, 40], [JPEG, 'image/jpeg', 40, 60], [GIF, 'image/gif', 1, 1], [WEBP, 'image/webp', 60, 40]]) {
      // Neither the name nor the type that is claimed count.
      const media = await image(ann, data, 'A cat', 'holiday.html', 'text/html')
      const { id, url, thumbnail_url, size, created_at, ...rest } = media
      assert.deepEqual(rest, { alt: 'A cat', width, height, content_type, author: pick(ann, 'id', 'name') })
      assert.ok(id && Math.abs(new Date(created_at) - Date.now()) < 60_000)
      for (const path of [url, thumbnail_url]) {
        assert.match(path, /^\/media\//)
        assert.doesNotMatch(path, /holiday/)
        const { status, headers, data } = await file(path)
        assert.equal(status, 200)
        assert.match(headers.get('content-type'), path === url ? new RegExp(`^${content_type}$`) : /^image\//)
        assert.equal(headers.get('x-content-type-options'), 'nosniff')
        assert.match(headers.get('cache-control'), /max-age=31536000/)
        if (path === url) assert.equal(data.length, size)
        assert.ok(!data.includes('secret') && !data.includes('Exif'))
      }
    }
    assert.equal((await image(ann)).alt, '')
    await image(ann, png(), 'x'.repeat(200))
    is(await upload(ann, png(), 'x'.repeat(201)), 422)
    await refuses(ann, 'POST /api/media', new FormData(), 'file')
  })

  test('6.R2 what is no image is refused', async () => {
    const [ann] = await cast('author')
    const html = Buffer.from('<html><script>alert(1)</script></html>')
    for (const data of [html, Buffer.alloc(0), Buffer.from('BM' + 'x'.repeat(100)), png(300, 300).subarray(0, -20), JPEG.subarray(0, -60)]) {
      is(await upload(ann, data, 'x', 'a.png'), 415, 'unsupported_media')
    }
  })

  test('6.R2 the most bytes and pixels', async () => {
    const [ann] = await cast('author')
    const padded = (size) => Buffer.concat([GIF, Buffer.alloc(size - GIF.length)])
    is(await upload(ann, padded(5 * 1024 * 1024)), 201)
    for (const size of [5 * 1024 * 1024 + 1, 7_000_000]) is(await upload(ann, padded(size)), 413, 'too_large')
    is(await upload(ann, png(8000, 5000)), 201)
    is(await upload(ann, png(8000, 5001)), 422, 'too_many_pixels')
  })

  test('6.R3 an animated image stays animated', async () => {
    const [ann] = await cast('author')
    const { data } = await file((await image(ann, GIF)).url)
    assert.equal(data.toString('latin1').split('\x21\xf9\x04').length - 1, 3)
  })

  test('6.R4 who lists, changes, and deletes images', async () => {
    const [editor, admin, member, other] = await cast('editor', 'admin', 'member', 'author')
    const ann = await person('author')
    const [first, theirs, last] = [await image(ann), await image(other), await image(ann)]
    await ask(null, 'GET /api/media', 401)
    await ask(member, 'GET /api/media', 403)
    assert.deepEqual(await ask(ann, 'GET /api/media', 200), { items: [last, first], total: 2, page: 1, per_page: 20 })
    for (const who of [editor, admin]) {
      const all = ids(await ask(who, 'GET /api/media?per_page=100', 200))
      assert.deepEqual(all.filter((id) => [first.id, theirs.id, last.id].includes(id)), [last.id, theirs.id, first.id])
    }
    const path = `/api/media/${first.id}`
    for (const [who, status] of [[null, 401], [member, 403], [other, 403]]) {
      await ask(who, `PATCH ${path}`, status, { alt: 'x' })
      await ask(who, `DELETE ${path}`, status)
    }
    for (const who of [ann, editor, admin]) {
      const mine = await image(ann)
      assert.deepEqual(await ask(who, `PATCH /api/media/${mine.id}`, 200, { alt: 'New' }), { ...mine, alt: 'New' })
      await ask(who, `DELETE /api/media/${mine.id}`, 204)
      for (const url of [mine.url, mine.thumbnail_url]) assert.equal((await file(url)).status, 404)
      await ask(who, `DELETE /api/media/${mine.id}`, 404)
    }
    await refuses(ann, `PATCH ${path}`, { alt: 'x'.repeat(201) }, 'alt')
  })

  test('6.R5 the cover of a post', async () => {
    const [ann, editor] = await cast('author', 'editor')
    const media = await image(editor, png(), 'A cat')
    const cover = pick(media, 'id', 'url', 'thumbnail_url', 'alt', 'width', 'height')
    assert.equal((await write(ann)).cover, null)
    const post = await publish(ann, { cover_id: media.id, tags: [`cover ${media.id}`] })
    assert.deepEqual(post.cover, cover)
    assert.deepEqual((await ask(null, `GET /api/posts?tag=cover%20${media.id}`, 200)).items[0].cover, cover)
    assert.deepEqual((await change(editor, post.slug, { title: 'x' })).cover, cover)
    await ask(editor, `DELETE /api/media/${media.id}`, '409 media_in_use')
    assert.equal((await file(media.url)).status, 200)
    assert.equal((await change(editor, post.slug, { cover_id: null })).cover, null)
    assert.equal((await ask(null, `GET ${at(post.slug)}`, 200)).cover, null)
    await ask(editor, `DELETE /api/media/${media.id}`, 204)
    await refuses(ann, 'POST /api/posts', { title: 'x', cover_id: media.id }, 'cover_id')
    await change(editor, post.slug, { cover_id: media.id }, 422)
  })
})
