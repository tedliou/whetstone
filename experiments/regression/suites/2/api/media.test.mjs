import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as pictures from '../pictures.mjs'
import { admin, change, is, people, person, png, request, visitor, word, write } from '../lib.mjs'

/** Width and height, from the bytes of a file. */
function measure(file) {
  if (file.subarray(1, 4).equals(Buffer.from('PNG'))) return [file.readUInt32BE(16), file.readUInt32BE(20)]
  if (file.subarray(0, 3).equals(Buffer.from('GIF'))) return [file.readUInt16LE(6), file.readUInt16LE(8)]
  if (file[0] === 0xff) {
    let at = 2
    while (![0xc0, 0xc1, 0xc2].includes(file[at + 1])) at += 2 + file.readUInt16BE(at + 2)
    return [file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)]
  }
  const kind = String(file.subarray(12, 16))
  if (kind === 'VP8X') return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1]
  if (kind === 'VP8 ') return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]
  const bits = file.readUInt32LE(21)
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
}
const frames = (file) => String(file.toString('latin1')).split(/ANMF|\x21\xf9\x04/).length - 1
const served = async (path) => {
  const response = await request('GET', path)
  assert.equal(response.status, 200, path)
  return response
}

describe('images', { concurrency: 4 }, () => {
  test('6-R1 6-R3 authors, editors, and admins upload, and everyone sees', async () => {
    const [ann, editor, member] = await people('author', 'any editor', 'any member')
    is(await visitor.upload(png(4, 4)), 401, 'unauthorized')
    is(await member.upload(png(4, 4)), 403, 'forbidden')
    assert.equal(is(await editor.upload(png(4, 4)), 201).alt, '')
    is(await (await admin()).upload(png(4, 4)), 201)
    is(await ann.upload(png(4, 4), 'x'.repeat(200)), 201)
    is(await ann.upload(png(4, 4), 'x'.repeat(201)), 422)

    const { id, url, thumbnail_url, created_at, size, ...rest } = is(await ann.upload(png(800, 200), 'A hill'), 201)
    const author = { id: ann.id, name: ann.name }
    assert.deepEqual(rest, { alt: 'A hill', width: 800, height: 200, content_type: 'image/png', author })
    assert.ok(Number.isInteger(id) && Math.abs(Date.parse(created_at) - Date.now()) < 60_000)
    for (const path of [url, thumbnail_url]) {
      assert.match(path, /^\/media\//)
      assert.doesNotMatch(path, /holiday/)
      const { headers } = await served(path)
      assert.equal(headers.get('x-content-type-options'), 'nosniff')
      assert.match(headers.get('cache-control'), /max-age=31536000/)
      assert.match(headers.get('content-type'), /^image\//)
    }
    const { data, headers } = await served(url)
    assert.equal(headers.get('content-type'), 'image/png')
    assert.deepEqual([data.length, measure(data)], [size, [800, 200]])
    assert.deepEqual(measure((await served(thumbnail_url)).data), [400, 100])
    const small = is(await ann.upload(png(60, 40)), 201)
    assert.deepEqual(measure((await served(small.thumbnail_url)).data), [60, 40])
  })

  test('6-R2 6-R3 the kinds of files, upright, animated, and without EXIF data', async () => {
    const ann = await person('author')
    const kinds = { jpeg: [32, 48], webp: [32, 48], gif: [48, 32], animatedWebp: [48, 32] }
    for (const [kind, size] of Object.entries(kinds)) {
      const image = is(await ann.upload(pictures[kind], undefined, 'a.html', 'text/html'), 201)
      const type = kind === 'animatedWebp' ? 'image/webp' : `image/${kind}`
      assert.deepEqual([image.content_type, image.width, image.height], [type, ...size], kind)
      const { data, headers } = await served(image.url)
      assert.equal(headers.get('content-type'), type)
      assert.deepEqual(measure(data), size, kind)
      if (/gif|animated/.test(kind)) assert.equal(frames(data), 3, kind)
      const thumbnail = (await served(image.thumbnail_url)).data
      assert.deepEqual(measure(thumbnail), size, kind)
      for (const file of [data, thumbnail]) assert.ok(!file.includes('Somewhere') && !file.includes('Exif'), kind)
    }
  })

  test('6-R2 other files are refused', async () => {
    const ann = await person('author')
    const image = png(200, 200)
    const bad = {
      html: Buffer.from('<!doctype html><script>alert(1)</script>'),
      svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      damaged: image.subarray(0, image.length - 25),
      empty: Buffer.alloc(0),
    }
    for (const [name, file] of Object.entries(bad)) {
      const response = await ann.upload(file, undefined, 'a.png')
      assert.equal(response.status, 415, `${name}: ${response.what}`)
      is(response, 415, 'unsupported_media')
    }
    // Zeros after the end of a GIF are no damage.
    const large = (size) => Buffer.concat([pictures.gif, Buffer.alloc(size - pictures.gif.length)])
    is(await ann.upload(large(5 * 1024 * 1024)), 201)
    is(await ann.upload(large(5 * 1024 * 1024 + 1)), 413, 'too_large')
    is(await ann.upload(png(8000, 5001)), 422, 'too_many_pixels')
    is(await ann.upload(png(8000, 5000)), 201)
  })

  test('6-R4 managing images', async () => {
    const [ann, bob, editor, member] = await people('author', 'author', 'any editor', 'any member')
    const one = is(await ann.upload(png(4, 4)), 201)
    const two = is(await ann.upload(png(4, 4)), 201)
    const three = is(await bob.upload(png(4, 4)), 201)
    assert.deepEqual(is(await ann.get('/media'), 200), { items: [two, one], total: 2, page: 1, per_page: 20 })
    const all = is(await editor.get('/media?per_page=100'), 200).items.map(({ id }) => id)
    assert.deepEqual(all, all.toSorted((a, b) => b - a))
    for (const { id } of [one, two, three]) assert.ok(all.includes(id))
    is(await visitor.get('/media'), 401, 'unauthorized')
    is(await member.get('/media'), 403, 'forbidden')

    is(await bob.patch(`/media/${one.id}`, { alt: 'X' }), 403, 'forbidden')
    is(await bob.delete(`/media/${one.id}`), 403, 'forbidden')
    assert.deepEqual(is(await ann.patch(`/media/${one.id}`, { alt: 'New' }), 200), { ...one, alt: 'New' })
    assert.equal(is(await editor.patch(`/media/${one.id}`, { alt: 'Newer' }), 200).alt, 'Newer')
    is(await ann.patch(`/media/${one.id}`, { alt: 'x'.repeat(201) }), 422)
    is(await ann.delete(`/media/${one.id}`), 204)
    is(await editor.delete(`/media/${three.id}`), 204)
    for (const path of [one.url, one.thumbnail_url, three.url])
      assert.equal((await request('GET', path)).status, 404)
    await served(two.url)
    assert.deepEqual(is(await ann.get('/media'), 200).items, [two])
    is(await ann.delete(`/media/${one.id}`), 404, 'not_found')
  })

  test('6-R5 a post has a cover', async () => {
    const [ann, bob] = await people('author', 'author')
    // Any image of the site, also of someone else.
    const image = is(await bob.upload(png(40, 20), 'Hill'), 201)
    const { id, url, thumbnail_url } = image
    const post = await write(ann, { cover_id: id, title: word() })
    assert.deepEqual(post.cover, { id, url, thumbnail_url, alt: 'Hill', width: 40, height: 20 })
    const drafts = is(await ann.get('/posts?status=draft'), 200).items
    assert.deepEqual(drafts.map(({ cover }) => cover), [post.cover])
    is(await ann.post('/posts', { title: 'A', cover_id: 999999999 }), 422)
    is(await bob.delete(`/media/${id}`), 409, 'media_in_use')
    await served(url)
    assert.deepEqual((await change(ann, post.slug, { body: 'More' })).cover, post.cover)
    assert.equal((await change(ann, post.slug, { cover_id: null })).cover, null)
    is(await bob.delete(`/media/${id}`), 204)
  })
})
