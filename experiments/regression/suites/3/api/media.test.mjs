import { test } from 'node:test'

import { GIF, JPEG, MOVING_WEBP, PNG, WEBP, png, sizeOf } from '../images.mjs'
import * as lib from '../lib.mjs'

const { BASE, admin, all, assert, edit, ids, invalid, ok, people, person } = lib
const { publish, read, refused, together, upload, write } = lib

const add = (as, data, options) => ok(201, 'POST /api/media', upload(as, data, options))
async function file(path) {
  const response = await fetch(BASE + path)
  assert.equal(response.status, 200)
  return { headers: response.headers, data: Buffer.from(await response.arrayBuffer()) }
}
const missing = async (path) => assert.equal((await fetch(BASE + path)).status, 404)

together('spec 6: images', () => {
  test('6-R1 uploading', async () => {
    const [ann, member] = await people('author', 'member')
    const image = await add(ann, png(8, 4), { alt: 'A black box' })
    const { id, url, thumbnail_url, size, created_at, ...rest } = image
    assert.ok(Number.isInteger(id) && Date.parse(created_at))
    assert.equal(size, (await file(url)).data.length)
    const author = { id: ann.id, name: ann.name }
    const expected = { alt: 'A black box', width: 8, height: 4, content_type: 'image/png', author }
    assert.deepEqual(rest, expected)
    assert.equal((await add(ann, png(1, 1))).alt, '')
    await add(ann, png(1, 1), { alt: 'x'.repeat(200) })
    await invalid('POST /api/media', upload(ann, png(1, 1), { alt: 'x'.repeat(201) }))
    await invalid('POST /api/media', { as: ann, form: new FormData() })
    await refused(403, 'forbidden', 'POST /api/media', upload(member, png(1, 1)))
    await refused(401, 'unauthorized', 'POST /api/media', upload(undefined, png(1, 1)))
  })

  test('6-R2, 6-R3 every kind, by what the file is', async () => {
    const [ann] = await people('author')
    const kinds = [
      // The photo is turned: 60 by 30 in the file, upright 30 by 60.
      ['image/jpeg', JPEG, [30, 60], [30, 60]],
      ['image/png', PNG, [60, 30], [60, 30]],
      ['image/webp', WEBP, [900, 300], [400, 133]],
      ['image/gif', GIF, [20, 10], [20, 10]],
      ['image/webp', MOVING_WEBP, [20, 10], [20, 10]],
    ]
    for (const [type, data, size, small] of kinds) {
      const image = await add(ann, data, { name: 'secret-name.txt', type: 'text/plain' })
      assert.deepEqual([image.content_type, image.width, image.height], [type, ...size])
      const [served, thumbnail] = [await file(image.url), await file(image.thumbnail_url)]
      assert.equal(served.headers.get('content-type'), type)
      assert.match(thumbnail.headers.get('content-type'), /^image\//)
      assert.deepEqual(sizeOf(served.data), size)
      assert.deepEqual(sizeOf(thumbnail.data), small)
      for (const path of [image.url, image.thumbnail_url]) {
        assert.ok(path.startsWith('/media/') && !path.includes('secret-name'), path)
        const { headers, data } = await file(path)
        assert.equal(headers.get('x-content-type-options'), 'nosniff')
        assert.match(headers.get('cache-control'), /max-age=31536000/)
        assert.ok(!data.includes('SPYCAM') && !data.includes('Exif\0'), 'EXIF data')
      }
      const frames = (mark) => served.data.toString('latin1').split(mark).length - 1
      if (data === GIF) assert.equal(frames('\x21\xf9\x04'), 2)
      if (data === MOVING_WEBP) assert.equal(frames('ANMF'), 2)
    }
  })

  test('6-R2 what is refused', async () => {
    const [ann] = await people('author')
    const no = (status, code, data) => refused(status, code, 'POST /api/media', upload(ann, data))
    const whole = png(300, 300)
    const damaged = Buffer.from(whole)
    damaged[50] ^= 0xff
    for (const data of [
      Buffer.from('<html><script>alert(1)</script></html>'),
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      Buffer.alloc(0),
      whole.subarray(0, 60),
      damaged,
      JPEG.subarray(0, 700),
    ])
      await no(415, 'unsupported_media', data)
    const most = 5 * 1024 * 1024
    await add(ann, png(10, 10, most))
    await no(413, 'too_large', png(10, 10, most + 1))
    await no(413, 'too_large', png(10, 10, 2 * most))
    await add(ann, png(8000, 5000))
    await no(422, 'too_many_pixels', png(8001, 5000))
  })

  test('6-R4 the list, changing, and deleting', async () => {
    const [ann, bea, editor] = [await person('author'), ...(await people('author', 'editor'))]
    const member = (await people('member'))[0]
    const a = await add(ann, png(1, 1), { alt: 'old' })
    const b = await add(bea, png(1, 1))
    const c = await add(ann, png(1, 1))
    assert.deepEqual(ids(await all('/api/media', ann)), [c.id, a.id])
    const everything = ids(await all('/api/media', editor))
    assert.deepEqual(everything.filter((id) => [a.id, b.id, c.id].includes(id)), [c.id, b.id, a.id])
    await refused(403, 'forbidden', 'GET /api/media', { as: member })

    const change = `PATCH /api/media/${a.id}`
    assert.deepEqual(await ok(200, change, { as: ann, json: { alt: 'new' } }), { ...a, alt: 'new' })
    await ok(200, change, { as: editor, json: { alt: 'newer' } })
    await invalid(change, { as: ann, json: { alt: 'x'.repeat(201) } })
    for (const as of [bea, member]) {
      await refused(403, 'forbidden', change, { as, json: { alt: 'mine' } })
      await refused(403, 'forbidden', `DELETE /api/media/${a.id}`, { as })
    }
    await ok(204, `DELETE /api/media/${a.id}`, { as: ann })
    await ok(204, `DELETE /api/media/${c.id}`, { as: editor })
    for (const { url, thumbnail_url } of [a, c])
      for (const path of [url, thumbnail_url]) await missing(path)
    assert.deepEqual(await all('/api/media', ann), [])
  })

  test('6-R5 covers', async () => {
    const [ann, bea, editor] = await people('author', 'author', 'editor')
    const image = await add(bea, png(4, 2), { alt: 'Cover' })
    const { id, url, thumbnail_url, alt } = image
    const cover = { id, url, thumbnail_url, alt, width: 4, height: 2 }
    // An image of someone else is fine.
    const post = await publish(ann, { cover_id: id })
    assert.deepEqual((await read(undefined, post)).cover, cover)
    const draft = await write(ann, { cover_id: id })
    await refused(409, 'media_in_use', `DELETE /api/media/${id}`, { as: bea })
    const kept = await edit(editor, post, { title: 'Same cover' })
    assert.deepEqual(kept.cover, cover)
    assert.equal((await edit(editor, kept, { cover_id: null })).cover, null)
    await refused(409, 'media_in_use', `DELETE /api/media/${id}`, { as: await admin() })
    assert.equal((await edit(ann, draft, { cover_id: null })).cover, null)
    await ok(204, `DELETE /api/media/${id}`, { as: bea })
    await invalid('POST /api/posts', { as: ann, json: { title: 'x', cover_id: id } })
  })
})
