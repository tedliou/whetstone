// The key flows of the pages, in a browser. Runs in the image cms-accept-ui.
import { after, before, test } from 'node:test'

import { chromium } from 'playwright'

import { JPEG } from './images.mjs'
import * as lib from './lib.mjs'
import * as oauth from './oauth.mjs'

const { BASE, PASSWORD, admin, assert, comment, edit, eventually, ok, people } = lib
const { person, publish, read, sameTime, together, unique, url, write } = lib

let browser
before(async () => (browser = await chromium.launch()))
after(() => browser.close())

/** Opens a page of the site, for a person who is signed in already or for a visitor. */
async function open(t, path, as, options) {
  const context = await browser.newContext({ baseURL: BASE, ...options })
  t.after(() => context.close())
  context.setDefaultTimeout(20_000)
  const page = await context.newPage()
  if (as) {
    await page.goto('/login')
    await logIn(page, as)
    await page.getByRole('button', { name: 'Log out' }).waitFor()
  }
  await page.goto(path)
  return page
}
async function logIn(page, { email, password = PASSWORD }) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const link = (page, name) => page.getByRole('link', { name, exact: true })
const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true })
const at = (page, path) =>
  page.waitForURL((address) => decodeURIComponent(address.href.slice(BASE.length)) === path)
/** The post with this title in the editor, once it is saved. */
const saved = (as, slug, check) =>
  eventually(async () => {
    const post = await read(as, slug)
    check(post)
    return post
  })

together('the pages', () => {
  test('1-R4, 9-R7 the home page', async (t) => {
    const page = await open(t, '/')
    await heading(page, 'Presswork Beta').waitFor()
    await page.getByText('All systems working').waitFor()
    await page.route('**/api/health', (route) => route.fulfill({ status: 503, body: '' }))
    await page.reload()
    await page.getByText('Something is wrong').waitFor()
  })

  test('2-R9, 9-R7 registering, logging in and out', async (t) => {
    const page = await open(t, '/account')
    await at(page, '/login?redirect=/account')
    await page.goto('/register')
    const [email, name] = [`${unique()}@example.com`, `Ann ${unique()}`]
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Name').fill(name)
    await page.getByLabel('Password').fill(PASSWORD)
    await button(page, 'Create account').click()
    const header = page.locator('header')
    await header.getByText(name).waitFor()
    await page.reload()
    await header.getByText(name).waitFor()
    await button(page, 'Log out').click()
    await header.getByText(name).waitFor({ state: 'detached' })
    await page.goto('/account')
    await at(page, '/login?redirect=/account')
    await logIn(page, { email, password: 'wrong-password' })
    await page.getByRole('alert').waitFor()
    await logIn(page, { email })
    await at(page, '/account')
    await heading(page, 'Account').waitFor()
    await page.getByText('member').waitFor()
  })

  test('2-R9 an admin gives a role', async (t) => {
    const someone = await person()
    const as = await admin()
    const page = await open(t, '/admin/users', as)
    const row = page.getByRole('row').filter({ hasText: someone.email })
    await page.getByRole('row').nth(1).waitFor()
    while (!(await row.count())) {
      // While another account is removed, a row can move to a page that was seen already.
      if (await button(page, 'Next').isDisabled()) {
        await page.reload()
        await page.getByRole('row').nth(1).waitFor()
        continue
      }
      const first = await page.getByRole('row').nth(1).textContent()
      await button(page, 'Next').click()
      await page.getByRole('row').nth(1).filter({ hasNotText: first }).waitFor()
    }
    await row.getByRole('combobox').selectOption('author')
    await eventually(async () =>
      assert.equal((await ok(200, 'GET /api/users/me', { as: someone })).role, 'author'),
    )
  })

  test('3-R9, 4-R9 writing a post', async (t) => {
    const [editor] = await people('editor')
    const [title, word] = [unique(), unique()]
    const json = { name: `Category ${word}` }
    const { id } = await ok(201, 'POST /api/categories', { as: editor, json })
    const page = await open(t, '/admin/posts/new', editor)
    await page.getByLabel('Title').fill(title)
    await page.getByLabel('Body').fill('Some **bold** text')
    await page.getByRole('checkbox', { name: json.name }).check()
    await page.getByLabel('Tags').fill(`${word}, Vue`)
    await button(page, 'Save draft').click()
    const draft = await saved(editor, title, ({ status }) => assert.equal(status, 'draft'))
    assert.deepEqual([draft.categories[0].id, draft.tags], [id, ['vue', word].sort()])
    await at(page, `/admin/posts/${title}`)
    await page.goto('/admin/posts')
    await link(page, title).click()
    await at(page, `/admin/posts/${title}`)
    await button(page, 'Publish').click()
    await saved(editor, title, ({ status }) => assert.equal(status, 'published'))

    const reader = await open(t, `/category/${draft.categories[0].slug}`)
    await link(reader, title).click()
    await at(reader, `/posts/${title}`)
    await heading(reader, title).waitFor()
    await reader.getByText(editor.name).waitFor()
    assert.equal(await reader.locator('strong').textContent(), 'bold')
    await reader.goto(`/tag/${word}`)
    await link(reader, title).waitFor()

    await page.goto(`/admin/posts/${title}`)
    await button(page, 'Save draft').click()
    await saved(editor, title, ({ status }) => assert.equal(status, 'draft'))
    await reader.goto(`/posts/${title}`)
    await reader.getByRole('alert').waitFor()
    assert.equal(await heading(reader, title).count(), 0)
  })

  test('3-R9, 8-R8 two people edit, and an earlier version comes back', async (t) => {
    const [ann, editor] = await people('author', 'editor')
    const post = await write(ann, { title: `${unique()} one`, body: 'First' })
    const page = await open(t, `/admin/posts/${post.slug}`, ann)
    await page.getByLabel('Body').fill('What I typed')
    await edit(editor, post, { body: 'Second' })
    await button(page, 'Save draft').click()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.getByLabel('Body').inputValue(), 'What I typed')
    assert.equal((await read(ann, post)).body, 'Second')
    await page.reload()
    await page.getByRole('heading', { name: 'Earlier versions' }).waitFor()
    await page.getByRole('button', { name: /^Restore/ }).click()
    await saved(ann, post, ({ body }) => assert.equal(body, 'First'))
    await eventually(async () =>
      assert.equal(await page.getByLabel('Body').inputValue(), 'First'),
    )
  })

  test('8-R8 scheduling in the time zone of the reader', async (t) => {
    const ann = await person('author')
    const title = unique()
    const page = await open(t, '/admin/posts/new', ann, {
      timezoneId: 'Asia/Taipei',
      locale: 'en-GB',
    })
    const year = new Date().getFullYear() + 1
    await page.getByLabel('Title').fill(title)
    await page.getByLabel('Publish at').fill(`${year}-05-06T07:08`)
    await button(page, 'Schedule').click()
    const post = await saved(ann, title, ({ status }) => assert.equal(status, 'scheduled'))
    sameTime(post.publish_at, `${year}-05-06T07:08:00+08:00`)
    await page.goto('/admin/posts')
    const item = page.getByRole('listitem').filter({ hasText: title })
    assert.match(await item.textContent(), /0?7:08/)
  })

  test('3-R9, 4-R9 finding posts', async (t) => {
    const [ann] = await people('author')
    const word = unique()
    for (let n = 1; n <= 21; n++) await publish(ann, { title: `${word} no ${n}.` })
    const page = await open(t, '/')
    await page.getByLabel('Search').fill(word)
    await page.getByLabel('Search').press('Enter')
    await link(page, `${word} no 21.`).waitFor()
    assert.equal(await link(page, 'Newer').count(), 0)
    assert.equal(await link(page, `${word} no 1.`).count(), 0)
    await link(page, 'Older').click()
    await link(page, `${word} no 1.`).waitFor()
    assert.equal(await link(page, 'Older').count(), 0)
    // The address can be shared.
    const other = await open(t, page.url())
    await link(other, `${word} no 1.`).waitFor()
    assert.equal(await other.getByLabel('Search').inputValue(), word)
    await link(other, 'Newer').click()
    await link(other, `${word} no 21.`).waitFor()
  })

  test('4-R9 the tree of categories', async (t) => {
    const [editor] = await people('editor')
    const [top, low] = [unique(), unique()]
    const page = await open(t, '/admin/categories', editor)
    const save = async (name, parent) => {
      await page.getByLabel('Name').fill(name)
      if (parent) await page.getByLabel('Parent').selectOption({ label: parent })
      await button(page, 'Save').click()
      await page.getByRole('listitem').filter({ hasText: name }).first().waitFor()
    }
    await save(top)
    await save(low, top)
    const nested = (where) => where.locator('li li').filter({ hasText: low })
    await nested(page).waitFor()
    const home = await open(t, '/')
    await nested(home).getByRole('link', { name: low }).click()
    await at(home, `/category/${low}`)
  })

  test('5-R9 comments', async (t) => {
    const ann = await person('author')
    const writer = await person()
    const post = await publish(ann)
    const [first, reply, spam] = ['A first comment', 'A reply to it', 'Buy this']
    const page = await open(t, `/posts/${post.slug}`, writer)
    for (const text of [first, spam]) {
      await page.getByLabel('Comment').fill(text)
      await button(page, 'Send').click()
      await page.getByRole('listitem').filter({ hasText: text }).waitFor()
    }
    assert.equal(await page.getByText('Waiting for approval').count(), 2)

    const desk = await open(t, '/admin/comments', ann)
    const item = (text) => desk.getByRole('listitem').filter({ hasText: text })
    await button(item(first), 'Approve').click()
    await item(first).waitFor({ state: 'detached' })
    await button(item(spam), 'Spam').click()
    await item(spam).waitFor({ state: 'detached' })
    const [{ id }] = await lib.all(`${url(post)}/comments`)
    await comment(ann, post, { body: reply, parent_id: id })

    const reader = await open(t, `/posts/${post.slug}`)
    await reader.locator('li li').filter({ hasText: reply }).waitFor()
    await reader.getByText(first).waitFor()
    assert.equal(await reader.getByText(spam).count(), 0)
    assert.equal(await reader.getByLabel('Comment').count(), 0)
  })

  test('6-R3, 6-R7 images', async (t) => {
    const ann = await person('author')
    const [alt, title] = [unique(), unique()]
    const page = await open(t, '/admin/media', ann)
    const file = { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: JPEG }
    await page.getByLabel('Image', { exact: true }).setInputFiles(file)
    await page.getByLabel('Description').fill(alt)
    await button(page, 'Upload').click()
    await page.getByRole('img', { name: alt }).waitFor()
    await page.goto('/admin/posts/new')
    await page.getByLabel('Title').fill(title)
    await page.getByRole('group', { name: 'Cover' }).getByLabel(alt).check()
    await button(page, 'Publish').click()
    const { cover } = await saved(ann, title, ({ status }) => assert.equal(status, 'published'))

    const reader = await open(t, `/?q=${title}`)
    const src = () => reader.getByRole('img', { name: alt }).getAttribute('src')
    assert.equal(await src(), cover.thumbnail_url)
    await link(reader, title).click()
    await heading(reader, title).waitFor()
    assert.equal(await src(), cover.url)
    // Upright, the photo is red at the top and blue at the bottom.
    const colors = await reader.evaluate(async (urls) => {
      const seen = []
      for (const url of urls) {
        const image = await createImageBitmap(await (await fetch(url)).blob())
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
        canvas.drawImage(image, 0, 0)
        for (const y of [5, image.height - 5]) {
          const [red, , blue] = canvas.getImageData(15, y, 1, 1).data
          seen.push(red > blue ? 'red' : 'blue')
        }
      }
      return seen
    }, [cover.url, cover.thumbnail_url])
    assert.deepEqual(colors, ['red', 'blue', 'red', 'blue'])
  })

  test('7-R7, 7-R12 giving an application access', async (t) => {
    const ann = await person('author')
    const name = `Helper ${unique()}`
    const client = await oauth.register(name)
    const address = `/oauth/authorize?${new URLSearchParams(oauth.request(client))}`
    const page = await open(t, address)
    await page.route('http://127.0.0.1:8099/**', (route) => route.fulfill({ body: 'back' }))
    const answered = async (choice) => {
      await page.getByText(name).waitFor()
      await page.getByText('posts:write').waitFor()
      await button(page, choice).click()
      await page.waitForURL('http://127.0.0.1:8099/**')
      return Object.fromEntries(new URL(page.url()).searchParams)
    }
    // A visitor logs in first, and comes back to the question.
    await logIn(page, ann)
    const { code, ...rest } = await answered('Allow')
    assert.deepEqual(rest, { from: 'site', state: 'a state', iss: BASE })
    const { body } = await oauth.redeem(client, code)
    await oauth.works(body.access_token)

    await page.goto(BASE + address)
    assert.equal((await answered('Deny')).error, 'access_denied')
    await page.goto(`${BASE}/account`)
    const item = page.getByRole('listitem').filter({ hasText: name })
    assert.match(await item.textContent(), /posts:read.*posts:write/s)
    await item.getByRole('button', { name: /^Remove/ }).click()
    await item.waitFor({ state: 'detached' })
    await oauth.works(body.access_token, 401)
  })

  test('9-R4 an old address leads to the new one', async (t) => {
    const [ann, editor] = await people('author', 'editor')
    const [title, slug] = [unique(), unique()]
    await edit(editor, await publish(ann, { title }), { slug })
    const page = await open(t, `/posts/${title}`)
    await at(page, `/posts/${slug}`)
    await heading(page, title).waitFor()
  })
})
