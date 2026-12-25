// The key flows of the pages, in a browser.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import * as pictures from './pictures.mjs'
import {
  ADMIN, BASE, PASSWORD, REDIRECT, application, asking, change, is, people, person, png, publish, redeem,
  visitor, word, write,
} from './lib.mjs'

let browser
before(async () => (browser = await chromium.launch()))
after(() => browser.close())

/** A page of its own, for a person who is signed in, or for a visitor. */
async function open(t, path, who, options) {
  const context = await browser.newContext({ baseURL: BASE, locale: 'en-GB', ...options })
  context.setDefaultTimeout(30_000)
  t.after(() => context.close())
  const page = await context.newPage()
  if (who) {
    await page.goto(`/login?redirect=${encodeURIComponent(path)}`)
    await logIn(page, who)
    await see(page.getByRole('button', { name: 'Log out' }))
  } else await page.goto(path)
  return page
}
async function logIn(page, { email, password = PASSWORD }) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Log in').click()
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const link = (page, name) => page.getByRole('link', { name, exact: true })
const see = (locator) => locator.first().waitFor()
const isLogin = ({ pathname }) => pathname === '/login'
const at = (page, path) => page.waitForURL((url) => decodeURIComponent(url.pathname + url.search) === path)
/** Waits until this holds. */
async function eventually(check) {
  for (const end = Date.now() + 30_000; ; await new Promise((done) => setTimeout(done, 50)))
    try {
      return await check()
    } catch (error) {
      if (Date.now() > end) throw error
    }
}
const heading = (page, text) =>
  eventually(async () => assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), text))
const loaded = (image) => eventually(async () => assert.ok(await image.evaluate((each) => each.naturalWidth)))
const saved = (page, path = '/api/posts') =>
  page.waitForResponse((each) => each.url().includes(path) && each.request().method() !== 'GET' && each.ok())

describe('pages', { concurrency: 4 }, () => {
  test('1-R4 3-R9 9-R7 the home page says how the site is', async (t) => {
    const page = await open(t, '/')
    await heading(page, 'Presswork Beta')
    await see(page.locator('footer').getByText('All systems working'))
    await page.route('**/api/health', (route) =>
      route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{"status":503,"title":"x","code":"x"}' }),
    )
    await page.reload()
    await see(page.locator('footer').getByText('Something is wrong'))
  })

  test('2-R9 9-R7 registering, logging in, and logging out', async (t) => {
    const page = await open(t, '/register')
    const [email, name] = [`${word()}@example.com`, word()]
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Name').fill(name)
    await page.getByLabel('Password').fill('1234567890')
    await button(page, 'Create account').click()
    await see(page.locator('header').getByText(name))
    await button(page, 'Log out').click()
    await button(page, 'Log out').waitFor({ state: 'detached' })
    assert.equal(await page.locator('header').getByText(name).count(), 0)

    for (const path of ['/admin/posts', '/admin/users', '/admin/media', '/account']) {
      await page.goto(path)
      await page.waitForURL(isLogin)
    }
    await logIn(page, { email, password: '1234567890' })
    await at(page, '/account')
    await see(page.locator('header').getByText(name))
    await page.reload()
    await see(page.locator('header').getByText(name))
    await page.getByLabel('Name').fill(`${name} Lee`)
    await page.getByLabel('Name').press('Enter')
    await see(page.locator('header').getByText(`${name} Lee`))
  })

  test('2-R9 4-R9 the pages of an admin', async (t) => {
    const page = await open(t, '/admin/users', ADMIN)
    await see(page.getByText(ADMIN.email))
    await page.goto('/admin/categories')
    const name = word()
    await page.getByLabel('Name').fill(name)
    await page.getByLabel('Name').press('Enter')
    await see(page.getByText(name))
    assert.ok(is(await visitor.get('/categories'), 200).some((each) => each.name === name))
  })

  test('3-R9 4-R9 6-R7 writing and publishing a post', async (t) => {
    const [ann, editor] = await people('author', 'any editor')
    const category = is(await editor.post('/categories', { name: word() }), 201)
    const alt = word()
    is(await ann.upload(pictures.jpeg, alt), 201)
    const title = word()
    const page = await open(t, '/admin/posts/new', ann)
    await page.getByLabel('Title').fill(title)
    await page.getByLabel('Body').fill('Some **bold** text <img src=x onerror="document.title=\'hacked\'">')
    await page.getByRole('checkbox', { name: category.name }).check()
    await page.getByLabel('Tags').fill(`${title}, Vue`)
    await page.getByRole('group', { name: 'Cover' }).getByLabel(alt).check()
    let response = saved(page)
    await button(page, 'Save draft').click()
    const draft = await (await response).json()
    assert.deepEqual(
      [draft.status, draft.title, draft.tags, draft.categories[0].id, draft.cover.alt],
      ['draft', title, [title, 'vue'].sort(), category.id, alt],
    )
    await at(page, `/admin/posts/${title}`)

    await page.goto('/admin/posts')
    await link(page, title).click()
    await eventually(async () => assert.equal(await page.getByLabel('Title').inputValue(), title))
    assert.match(await page.getByLabel('Tags').inputValue(), /vue/)
    assert.ok(await page.getByRole('checkbox', { name: category.name }).isChecked())
    response = saved(page)
    await button(page, 'Publish').click()
    const post = await (await response).json()
    assert.deepEqual([post.status, post.tags, post.cover], ['published', draft.tags, draft.cover])

    // A visitor finds it by its category, its tag, and in a search.
    const reader = await open(t, `/category/${category.slug}`)
    await see(link(reader, title))
    await loaded(reader.locator(`li:has-text("${title}") img`))
    await reader.goto(`/tag/${title}`)
    await link(reader, title).click()
    await at(reader, `/posts/${title}`)
    await heading(reader, title)
    await see(reader.getByText(ann.name))
    assert.equal(await reader.locator('strong').innerText(), 'bold')
    assert.notEqual(await reader.title(), 'hacked')
    // The photo is upright: its red side, which was on the left, is at the top.
    const cover = reader.getByRole('img', { name: alt })
    await loaded(cover)
    const [top, bottom] = await cover.evaluate((image) => {
      const context = Object.assign(document.createElement('canvas'), { width: 32, height: 48 }).getContext('2d')
      context.drawImage(image, 0, 0, 32, 48)
      return [4, 44].map((y) => [...context.getImageData(16, y, 1, 1).data])
    })
    assert.ok(top[0] > 200 && top[2] < 60 && bottom[2] > 200 && bottom[0] < 60, `${top} ${bottom}`)

    // "Save draft" on a published post unpublishes it.
    const desk = await open(t, `/admin/posts/${title}`, editor)
    response = saved(desk)
    await button(desk, 'Save draft').click()
    assert.equal((await (await response).json()).status, 'draft')
    is(await visitor.get(`/posts/${title}`), 404)
  })

  test('3-R9 what was typed stays when someone else saved first', async (t) => {
    const [ann, editor] = await people('author', 'any editor')
    const post = await write(ann, { body: 'First' })
    const page = await open(t, `/admin/posts/${post.slug}`, ann)
    await page.getByLabel('Body').fill('Typed')
    await change(editor, post.slug, { body: 'Theirs' })
    const refused = page.waitForResponse((each) => each.status() === 412)
    await button(page, 'Save draft').click()
    await refused
    await see(page.getByRole('alert').filter({ hasText: /\S/ }))
    assert.equal(await page.getByLabel('Body').inputValue(), 'Typed')
    assert.equal(is(await ann.get(`/posts/${post.slug}`), 200).body, 'Theirs')
  })

  test('3-R9 4-R9 9-R3 finding posts', async (t) => {
    const [editor] = await people('any editor')
    const w = word()
    const parent = is(await editor.post('/categories', { name: `${w} up` }), 201)
    const child = is(await editor.post('/categories', { name: `${w} down`, parent_id: parent.id }), 201)
    const posts = []
    for (let n = 0; n < 21; n++) posts.push(await publish(editor, { title: `${w} ${n}`, category_ids: [child.id] }))
    const page = await open(t, '/')
    await page.getByLabel('Search').fill(w)
    await page.getByLabel('Search').press('Enter')
    await at(page, `/?q=${w}`)
    await see(link(page, `${w} 20`))
    const shown = () => page.getByRole('link', { name: new RegExp(`^${w} \\d+$`) }).allInnerTexts()
    assert.deepEqual(await shown(), posts.slice(1).reverse().map(({ title }) => title))
    assert.equal(await link(page, 'Newer').count(), 0)
    await link(page, 'Older').click()
    await see(link(page, `${w} 0`))
    // The address leads to the same page.
    await page.reload()
    await see(link(page, `${w} 0`))
    assert.deepEqual(await shown(), [`${w} 0`])
    assert.equal(await page.getByLabel('Search').inputValue(), w)
    assert.equal(await link(page, 'Older').count(), 0)
    await link(page, 'Newer').click()
    await see(link(page, `${w} 20`))

    const nested = page.locator('li', { has: link(page, parent.name) }).locator('li')
    await nested.getByRole('link', { name: child.name }).click()
    await at(page, `/category/${child.slug}`)
    await see(link(page, `${w} 20`))
    await link(page, `${w} 20`).click()
    await at(page, `/posts/${posts[20].slug}`)
    await heading(page, `${w} 20`)
  })

  test('5-R9 comments and their approval', async (t) => {
    const [ann, member] = await people('author', 'member')
    const { slug } = await publish(ann)
    const page = await open(t, `/posts/${slug}`, member)
    // Plain text, whatever it looks like.
    const text = `<i>${word()}</i>`
    await page.getByLabel('Comment').fill(text)
    await button(page, 'Send').click()
    await see(page.locator('li', { hasText: text }).getByText('Waiting for approval'))
    const spam = word()
    is(await member.post(`/posts/${slug}/comments`, { body: spam }), 201)

    const desk = await open(t, '/admin/comments', ann)
    for (const [body, name] of [[text, 'Approve'], [spam, 'Spam']]) {
      await button(desk.locator('li', { hasText: body }), name).click()
      await desk.getByText(body).waitFor({ state: 'detached' })
    }
    const [{ id, status }] = is(await visitor.get(`/posts/${slug}/comments`), 200).items
    assert.equal(status, 'approved')
    const reply = word()
    is(await ann.post(`/posts/${slug}/comments`, { body: reply, parent_id: id }), 201)
    const reader = await open(t, `/posts/${slug}`)
    await see(reader.locator('li', { hasText: text }).locator('li', { hasText: reply }))
    assert.equal(await reader.getByText(spam).count(), 0)
    assert.equal(await reader.getByText('Waiting for approval').count(), 0)
  })

  test('6-R7 uploading an image', async (t) => {
    const ann = await person('author')
    const page = await open(t, '/admin/media', ann)
    const alt = word()
    await page.getByLabel('Image', { exact: true }).setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png(40, 20) })
    await page.getByLabel('Description').fill(alt)
    await button(page, 'Upload').click()
    await loaded(page.getByRole('img', { name: alt }))
    assert.equal(is(await ann.get('/media'), 200).items[0].alt, alt)
  })

  test('8-R8 scheduling, and earlier versions', async (t) => {
    const ann = await person('author')
    const { slug, title } = await write(ann, { body: 'First' })
    await change(ann, slug, { body: 'Second' })
    // Far from the time zone of the site, and without summer time.
    const page = await open(t, `/admin/posts/${slug}`, ann, { timezoneId: 'Asia/Kathmandu' })
    await see(page.getByText('Earlier versions'))
    let response = saved(page)
    await page.getByRole('button', { name: 'Restore' }).click()
    assert.equal((await (await response).json()).body, 'First')
    await eventually(async () => assert.equal(await page.getByLabel('Body').inputValue(), 'First'))

    const year = new Date().getUTCFullYear() + 1
    await page.getByLabel('Publish at').fill(`${year}-03-04T21:34`)
    response = saved(page)
    await button(page, 'Schedule').click()
    const post = await (await response).json()
    assert.deepEqual([post.status, Date.parse(post.publish_at)], ['scheduled', Date.parse(`${year}-03-04T15:49:00Z`)])
    await page.goto('/admin/posts')
    await see(page.locator('li', { hasText: title }).getByText('21:34'))
  })

  test('9-R4 the page of an old address goes on to the new one', async (t) => {
    const [editor] = await people('any editor')
    const [old, now] = [word(), word()]
    const { title } = await publish(editor, { slug: old })
    await change(editor, old, { slug: now })
    const page = await open(t, `/posts/${old}`)
    await at(page, `/posts/${now}`)
    await heading(page, title)
  })

  test('7-R7 7-R12 giving an application access, and removing it', async (t) => {
    const member = await person()
    const { client_id, name } = await application()
    const path = `/oauth/authorize?${new URLSearchParams(asking(client_id))}`
    const page = await open(t, 'about:blank')
    await page.route(`${REDIRECT}*`, (route) => route.fulfill({ body: 'Back' }))
    const back = async () => {
      await page.waitForURL(`${REDIRECT}?*`)
      return Object.fromEntries(new URL(page.url()).searchParams)
    }
    await page.goto(path)
    await page.waitForURL(isLogin)
    await logIn(page, member)
    await see(page.getByText(name))
    await button(page, 'Deny').click()
    assert.deepEqual(await back(), { error: 'access_denied', state: 'st&te 1', iss: BASE })
    await page.goto(path)
    await button(page, 'Allow').click()
    const { code, ...rest } = await back()
    assert.deepEqual(rest, { state: 'st&te 1', iss: BASE })
    assert.equal((await redeem(client_id, code)).status, 200)

    await page.goto('/account')
    const item = page.locator('li', { hasText: name })
    for (const scope of ['posts:read', 'posts:write']) await see(item.getByText(scope))
    await item.getByRole('button', { name: 'Remove' }).click()
    await item.waitFor({ state: 'detached' })
    assert.deepEqual(is(await member.get('/users/me/authorizations'), 200), [])

    // An address that is not registered is never followed.
    await page.goto(path.replace('callback', 'other'))
    await button(page, 'Allow').click()
    await see(page.getByRole('alert').filter({ hasText: /\S/ }))
    assert.equal(new URL(page.url()).pathname, '/oauth/authorize')
  })
})
