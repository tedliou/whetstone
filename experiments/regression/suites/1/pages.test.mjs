// The key flows of the pages. Runs in the image cms-accept-ui, which has the browser.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { expect as baseExpect } from 'playwright/test'
import { ADMIN_EMAIL, ADMIN_PASSWORD, BASE, JPEG, PASSWORD, admin, ask, at, cast, change, image, person, png, publish, register, suite, unique, wish, write } from './lib.mjs'

const expect = baseExpect.configure({ timeout: 15_000 })
let browser
before(async () => (browser = await chromium.launch()))
after(() => browser.close())

/** A test with a page of its own. */
const flow = (name, run, options) =>
  test(name, async () => {
    const context = await browser.newContext({ baseURL: BASE, locale: 'en-US', ...options })
    context.setDefaultTimeout(15_000)
    try {
      await run(await context.newPage())
    } finally {
      await context.close()
    }
  })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const link = (page, name) => page.getByRole('link', { name, exact: true })
const field = (page, name) => page.getByLabel(name, { exact: true })
const heading = (page) => page.getByRole('heading', { level: 1 })

/** Opens a page that needs a sign-in, and signs in on the way. */
async function open(page, who, path) {
  await page.goto(path)
  await expect(page).toHaveURL(/\/login/)
  await field(page, 'Email').fill(who.email)
  await field(page, 'Password').fill(who.email === ADMIN_EMAIL ? ADMIN_PASSWORD : PASSWORD)
  await button(page, 'Log in').click()
  await expect(page).toHaveURL(new URL(path, BASE).href)
}

/** Presses a button that sends a change, and waits until the API has done it. */
async function press(page, name, status = 200) {
  const done = page.waitForResponse((response) => response.request().method() !== 'GET' && response.url().includes('/api/'))
  await button(page, name).click()
  assert.equal((await done).status(), status)
}

suite('pages', () => {
  flow('1.R4 9.R7 the home page has the name of the site and its state', async (page) => {
    await page.goto('/')
    await expect(heading(page)).toHaveText('Presswork Beta')
    await expect(page.locator('footer')).toContainText('All systems working')
    await page.route('**/api/health', (route) => route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{"status":503,"title":"x","code":"x"}' }))
    await page.reload()
    await expect(page.locator('footer')).toContainText('Something is wrong')
    await expect(page.getByText('All systems working')).toHaveCount(0)
  })

  flow('2.R9 9.R7 registering, logging in, and logging out', async (page) => {
    const [email, name] = [`${unique()}@example.com`, unique('Ann ')]
    await page.goto('/register')
    await field(page, 'Email').fill(email)
    await field(page, 'Name').fill(name)
    await field(page, 'Password').fill(PASSWORD)
    const created = page.waitForResponse((response) => response.url().endsWith('/api/users'))
    await button(page, 'Create account').click()
    assert.equal((await created).status(), 201)

    const visitor = await browser.newPage({ baseURL: BASE })
    await open(visitor, { email }, '/account')
    const header = visitor.getByRole('banner')
    await expect(header).toContainText(name)
    await visitor.reload()
    await expect(header).toContainText(name)
    await button(visitor, 'Log out').click()
    await expect(header).not.toContainText(name)
    await expect(header).toContainText('Log in')
    await visitor.goto('/admin/users')
    await expect(visitor).toHaveURL(/\/login/)
    await field(visitor, 'Email').fill(email)
    await field(visitor, 'Password').fill('wrong-wrong')
    await button(visitor, 'Log in').click()
    await expect(visitor.getByRole('alert')).toBeVisible()
    await expect(button(visitor, 'Log out')).toHaveCount(0)
    await visitor.close()
  })

  flow('2.R9 9.R1 an admin sees the people', async (page) => {
    await open(page, await admin(), '/admin/users')
    const main = page.getByRole('main')
    await expect(main).toContainText(ADMIN_EMAIL)
    await expect(main).toContainText('member')
    await expect(main).not.toContainText('subscriber')
  })

  flow('3.R9 4.R9 6.R7 a reader searches, turns pages, and opens a post', async (page) => {
    const [editor] = await cast('editor')
    const word = unique()
    const cover = await image(editor, png(800, 400), unique('A cat '))
    for (let left = 20; left > 0; left--) await publish(editor, { title: `Old ${word}` })
    await publish(editor, { title: `Last ${word}`, body: 'Some *text*', cover_id: cover.id, slug: word })
    await page.goto('/')
    await expect(page.locator('main a[href*="/posts/"]')).not.toHaveCount(0)
    await field(page, 'Search').fill(word)
    await field(page, 'Search').press('Enter')
    const posts = page.locator('main a[href*="/posts/"]')
    await expect(posts).toHaveCount(20)
    await expect(posts.first()).toHaveText(`Last ${word}`)
    await expect(page.getByAltText(cover.alt)).toHaveAttribute('src', cover.thumbnail_url)
    await expect(link(page, 'Newer')).toHaveCount(0)
    await link(page, 'Older').click()
    await expect(posts).toHaveCount(1)
    // The address holds the search and the page.
    await page.goto(page.url())
    await expect(posts).toHaveCount(1)
    await expect(field(page, 'Search')).toHaveValue(word)
    await expect(link(page, 'Older')).toHaveCount(0)
    await link(page, 'Newer').click()
    await expect(posts).toHaveCount(20)
    await posts.first().click()
    await expect(page).toHaveURL(`/posts/${word}`)
    await expect(heading(page)).toHaveText(`Last ${word}`)
    await expect(page.getByRole('main')).toContainText(editor.name)
    await expect(page.locator('main em')).toHaveText('text')
    await expect(page.getByAltText(cover.alt)).toHaveAttribute('src', cover.url)
  })

  flow('4.R9 categories and tags lead to their posts', async (page) => {
    const [editor] = await cast('editor')
    const [top, low, tag] = ['Top ', 'Low ', 'tag '].map(unique)
    const parent = await ask(editor, 'POST /api/categories', 201, { name: top })
    const child = await ask(editor, 'POST /api/categories', 201, { name: low, parent_id: parent.id })
    const { title } = await publish(editor, { category_ids: [child.id], tags: [tag] })
    await write(editor, { title: `${title} draft`, category_ids: [child.id], tags: [tag] })
    await page.goto('/')
    const nested = page.getByRole('listitem').filter({ has: link(page, top) }).getByRole('listitem')
    await expect(link(nested, low)).toBeVisible()
    await link(page, top).click()
    await expect(page).toHaveURL(`/category/${parent.slug}`)
    for (const path of [`/category/${child.slug}`, `/tag/${encodeURIComponent(tag)}`]) {
      await expect(page.locator('main a[href*="/posts/"]')).toHaveText([title])
      await page.goto(path)
    }
    await expect(page.locator('main a[href*="/posts/"]')).toHaveText([title])
  })

  flow('4.R9 an editor makes a category', async (page) => {
    const [editor] = await cast('editor')
    const [top, name] = [unique('Top '), unique('New ')]
    await ask(editor, 'POST /api/categories', 201, { name: top })
    await open(page, editor, '/admin/categories')
    const main = page.getByRole('main')
    await expect(main).toContainText(top)
    // No spec names the fields: the first one is the name.
    await main.getByRole('textbox').first().fill(name)
    await main.getByRole('textbox').first().press('Enter')
    await expect(main.getByRole('listitem').filter({ hasText: name })).toBeVisible()
    assert.ok((await ask(null, 'GET /api/categories', 200)).some((each) => each.name === name))
  })

  flow('9.R4 the page of an old address goes on to the new one', async (page) => {
    const [editor] = await cast('editor')
    const [old, now] = [unique(), unique()]
    const { title } = await publish(editor, { slug: old })
    await change(editor, old, { slug: now })
    await page.goto(`/posts/${old}`)
    await expect(page).toHaveURL(`/posts/${now}`)
    await expect(heading(page)).toHaveText(title)
  })

  flow('3.R9 4.R9 6.R7 an author writes and publishes a post', async (page) => {
    const [editor] = await cast('editor')
    const ann = await person('author')
    const category = await ask(editor, 'POST /api/categories', 201, { name: unique('Category ') })
    const cover = await image(ann, png(), unique('A cat '))
    const title = unique('Mine ')
    await open(page, ann, '/admin/posts/new')
    await field(page, 'Title').fill(title)
    await field(page, 'Body').fill('Some *text*')
    await field(page, 'Tags').fill('Vue, API')
    await page.getByRole('checkbox', { name: category.name }).check()
    await page.getByRole('group', { name: 'Cover' }).getByLabel(cover.alt).check()
    await press(page, 'Save draft', 201)
    const [draft] = (await ask(ann, 'GET /api/posts?status=draft', 200)).items
    assert.deepEqual([draft.title, draft.body, draft.tags, draft.categories[0].id, draft.cover.id], [title, 'Some *text*', ['api', 'vue'], category.id, cover.id])

    await page.goto('/admin/posts')
    await link(page, title).click()
    await expect(page).toHaveURL(`/admin/posts/${draft.slug}`)
    await expect(field(page, 'Title')).toHaveValue(title)
    await expect(field(page, 'Body')).toHaveValue('Some *text*')
    await expect(page.getByRole('checkbox', { name: category.name })).toBeChecked()
    await field(page, 'Body').fill('Other text')
    await press(page, 'Publish')
    const post = await ask(null, `GET ${at(draft.slug)}`, 200)
    assert.deepEqual([post.body, post.tags, post.categories[0].id, post.cover.id], ['Other text', ['api', 'vue'], category.id, cover.id])
    await page.goto('/admin/posts')
    await expect(link(page, title)).toBeVisible()
  })

  flow('3.R9 "Save draft" unpublishes, and the editor says when someone else saved first', async (page) => {
    const [editor] = await cast('editor')
    const { slug } = await publish(editor)
    await open(page, editor, `/admin/posts/${slug}`)
    await expect(field(page, 'Title')).not.toHaveValue('')
    await press(page, 'Save draft')
    await ask(null, `GET ${at(slug)}`, 404)
    await change(editor, slug, { body: 'Theirs' })
    await field(page, 'Body').fill('Typed')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await press(page, 'Publish', 412)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(field(page, 'Body')).toHaveValue('Typed')
    const { body, status } = await ask(editor, `GET ${at(slug)}`, 200)
    assert.deepEqual([body, status], ['Theirs', 'draft'])
  })

  flow('8.R8 scheduling in the own time zone, and earlier versions', async (page) => {
    const [ann] = await cast('author')
    const { slug, title } = await write(ann, { body: 'First' })
    await open(page, ann, `/admin/posts/${slug}`)
    await field(page, 'Body').fill('Second')
    await field(page, 'Publish at').fill('2099-03-04T05:06')
    await press(page, 'Schedule')
    const post = await ask(ann, `GET ${at(slug)}`, 200)
    assert.deepEqual([post.status, Date.parse(post.publish_at), post.body], ['scheduled', Date.UTC(2099, 2, 3, 21, 6), 'Second'])
    await expect(page.getByRole('heading', { name: 'Earlier versions' })).toBeVisible()
    await page.getByRole('button', { name: /^Restore/ }).click()
    await expect(field(page, 'Body')).toHaveValue('First')
    assert.equal((await ask(ann, `GET ${at(slug)}`, 200)).body, 'First')
    await page.reload()
    await expect(field(page, 'Publish at')).toHaveValue(/^2099-03-04T05:06/)
    await page.goto('/admin/posts')
    await expect(page.getByRole('listitem').filter({ hasText: title })).toContainText(/\b0?5:06\b/)
  }, { timezoneId: 'Asia/Taipei' })

  flow('5.R9 comments are nested, and wait for approval', async (page) => {
    const [ann, member] = await Promise.all([person('author'), person()])
    const { slug } = await publish(ann)
    const comment = (who, body, parent_id) => ask(who, `POST ${at(slug)}/comments`, 201, { body, parent_id })
    const { id } = await comment(ann, 'The first')
    await comment(ann, 'The reply', id)
    await page.goto(`/posts/${slug}`)
    const first = page.getByRole('listitem').filter({ hasText: 'The first' })
    await expect(first.getByRole('listitem')).toContainText('The reply')

    await open(page, member, '/account')
    await page.goto(`/posts/${slug}`)
    await field(page, 'Comment').fill('Good one')
    await press(page, 'Send', 201)
    await expect(page.getByRole('listitem').filter({ hasText: 'Good one' })).toContainText('Waiting for approval')
    await comment(member, 'Bad one')

    const moderator = await browser.newPage({ baseURL: BASE })
    await open(moderator, ann, '/admin/comments')
    for (const [text, name, status] of [['Good one', 'Approve', 'approved'], ['Bad one', 'Spam', 'spam']]) {
      const item = moderator.getByRole('listitem').filter({ hasText: text })
      await button(item, name).click()
      await expect(item).toHaveCount(0)
      const { items } = await ask(ann, `GET /api/comments?status=${status}`, 200)
      assert.ok(items.some(({ body }) => body === text))
    }
    await moderator.close()
    await page.reload()
    await expect(page.getByText('Good one')).toBeVisible()
    await expect(page.getByText('Waiting for approval')).toHaveCount(0)
  })

  flow('6.R7 6.R3 uploading an image, which is upright and has a small copy', async (page) => {
    const [ann] = await cast('author2')
    const alt = unique('A cat ')
    await open(page, ann, '/admin/media')
    await field(page, 'Image').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPEG })
    await field(page, 'Description').fill(alt)
    await press(page, 'Upload', 201)
    await expect(page.getByAltText(alt)).toBeVisible()

    /** The size as a browser shows it, and whether it is red at the top and blue at the bottom. */
    const look = (url) =>
      page.evaluate(async (url) => {
        const picture = new Image()
        picture.src = url
        await picture.decode()
        const { naturalWidth: width, naturalHeight: height } = picture
        const drawing = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')
        drawing.drawImage(picture, 0, 0)
        const isLit = (y, color) => drawing.getImageData(width / 2, y, 1, 1).data[color] > 200
        return [width, height, isLit(2, 0) && isLit(height - 3, 2)]
      }, url)
    const [photo] = (await ask(ann, 'GET /api/media', 200)).items
    assert.equal(photo.alt, alt)
    // The thumbnail is not larger than the image.
    for (const url of [photo.url, photo.thumbnail_url]) assert.deepEqual(await look(url), [40, 60, true])
    const wide = await image(ann, png(1000, 500))
    assert.deepEqual((await look(wide.url)).slice(0, 2), [1000, 500])
    assert.deepEqual((await look(wide.thumbnail_url)).slice(0, 2), [400, 200])
  })

  flow('7.R7 7.R12 a person allows an application, and removes it', async (page) => {
    const member = await person()
    const app = await register()
    const path = `/oauth/authorize?${new URLSearchParams(wish(app))}`
    await page.route('http://127.0.0.1:9/**', (route) => route.fulfill({ body: 'The application' }))
    await open(page, member, path)
    const main = page.getByRole('main')
    for (const text of [app.name, 'posts:read', 'posts:write']) await expect(main).toContainText(text)
    await button(page, 'Deny').click()
    await page.waitForURL('http://127.0.0.1:9/**')
    assert.equal(new URL(page.url()).searchParams.get('error'), 'access_denied')
    await page.goto(path)
    await button(page, 'Allow').click()
    await page.waitForURL('http://127.0.0.1:9/**')
    const { code, ...rest } = Object.fromEntries(new URL(page.url()).searchParams)
    assert.ok(code)
    assert.deepEqual(rest, { a: '1', state: 'the state', iss: BASE })

    await page.goto('/account')
    const item = page.getByRole('listitem').filter({ hasText: app.name })
    await expect(item).toContainText('posts:read')
    await item.getByRole('button', { name: /^Remove/ }).click()
    await expect(item).toHaveCount(0)
    assert.deepEqual(await ask(member, 'GET /api/users/me/authorizations', 200), [])
    // An address that is not registered gets nobody.
    await page.goto(`/oauth/authorize?${new URLSearchParams(wish(app, { redirect_uri: 'http://127.0.0.1:9/other' }))}`)
    await button(page, 'Allow').click()
    await expect(page.getByRole('alert')).toBeVisible()
    assert.equal(new URL(page.url()).origin, BASE)
  })
})
