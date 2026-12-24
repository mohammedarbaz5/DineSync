import { test, expect, type Page, type Browser, type BrowserContext } from '@playwright/test'
import fs from 'node:fs'
import sharp from 'sharp'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { randomUUID } from 'node:crypto'
import { LocalStack } from './stack'

const base = process.env.PUBLIC_URL || 'http://localhost:5173'
const local = process.env.DINESYNC_E2E_EXTERNAL === 'true' ? null : new LocalStack()
const errors: string[] = []
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => btn(p, name).first().click()
function watch(p: Page) {
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 160))
  })
  p.on('pageerror', (e) => errors.push(e.message))
}
async function api(p: Page, path: string, method = 'GET', body?: unknown, key?: string) {
  const access = await p.evaluate(() => JSON.parse(sessionStorage.user || '{}').access)
  return p.request.fetch(base + '/api/v1' + path, {
    method,
    data: body,
    headers: { Authorization: 'Bearer ' + access, ...(key ? { 'Idempotency-Key': key } : {}) },
  })
}
async function get(p: Page, path: string) {
  const r = await api(p, path)
  expect(r.ok(), path).toBeTruthy()
  return (await r.json()).data
}
async function staff(browser: Browser, role: string) {
  const p = await browser.newPage()
  watch(p)
  await p.goto(base + '/login?demo=' + role)
  await p.waitForURL('**/' + role.toLowerCase())
  console.log('Opened', p.url())
  await expect(p.locator('.live')).toHaveText('Live')
  return p
}
async function token(admin: Page, table: string) {
  return (await get(admin, '/admin/tables')).tables.find((t: { number: string }) => t.number === table)
    .token
}
async function join(browser: Browser | BrowserContext, admin: Page, table: string, name: string) {
  const p = await browser.newPage()
  watch(p)
  await p.setViewportSize({ width: 390, height: 850 })
  await p.goto(base + '/table/' + (await token(admin, table)))
  await p.getByLabel('Your name').fill(name)
  await click(p, 'Join table')
  await expect(p.locator('.live')).toHaveText('Live')
  return p
}
async function add(p: Page, name: string) {
  await p.getByLabel('Search menu').fill(name)
  await p.locator('.dish').filter({ hasText: name }).first().click()
  await p.getByRole('button', { name: /Add to cart/ }).click()
  await expect(p.locator('.modal')).toHaveCount(0)
  await expect(p.locator('.dock b')).toBeVisible()
}
async function order(p: Page) {
  await p.locator('.dock button').nth(1).click()
  await click(p, 'Place order')
  await click(p, 'Confirm')
  await expect(p.getByText('Order placed', { exact: true })).toBeVisible()
  const number = await p.locator('.modal code').innerText()
  await click(p, 'Track order')
  return number
}
async function shot(p: Page, name: string) {
  if (process.env.DINESYNC_SCREENSHOTS !== 'true') return
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(850)
  await p.screenshot({
    path: 'docs/screenshots/' + name + '.png',
    animations: 'disabled',
    style: '.qrCard img { filter: blur(4px) }',
  })
  if (['ADMIN', 'GUEST', 'KITCHEN', 'WAITER'].includes(name)) {
    await sharp('docs/screenshots/' + name + '.png')
      .resize(1050)
      .webp({ quality: 85 })
      .toFile('frontend/public/previews/' + name + '.webp')
  }
}
async function resize(p: Page) {
  for (const width of [320, 375, 430, 768, 1024, 1440, 1850]) {
    await p.setViewportSize({ width, height: 900 })
    await p.waitForTimeout(100)
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
      p.url() + ' at ' + width,
    ).toBeLessThanOrEqual(width)
  }
  await p.setViewportSize({ width: 1440, height: 900 })
}
test.beforeAll(async ({ request }) => {
  if (process.env.DINESYNC_SCREENSHOTS === 'true') {
    fs.mkdirSync('docs/screenshots', { recursive: true })
    fs.mkdirSync('frontend/public/previews', { recursive: true })
  }
  if (local) return local.start()
  const result = await request.post('/api/v1/auth/login', { data: { demo: 'ADMIN' } })
  const auth = (await result.json()).data
  expect(auth?.actor.role).toBe('ADMIN')
  const reset = await request.post('/api/v1/demo/reset', {
    headers: { Authorization: 'Bearer ' + auth.access },
    timeout: 120000,
  })
  expect(reset.status(), await reset.text()).toBe(200)
})
test.afterAll(async () => {
  await local?.close()
})
test.afterEach(() => {
  expect(errors.splice(0)).toEqual([])
})
test('A · QR to review, staff, revenue and responsive layouts', async ({ browser, page }) => {
  watch(page)
  await page.goto('/')
  await expect(page.locator('.qrCard')).toBeVisible()
  await shot(page, 'landing')
  await resize(page)
  console.log('Landing verified')
  const qr = PNG.sync.read(
    Buffer.from((await page.locator('.qrCard img').getAttribute('src'))!.split(',')[1], 'base64'),
  )
  const url = jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height)!.data
  expect(url).toContain(base + '/table/')
  for (const [index, role] of ['Customer', 'Kitchen', 'Waiter', 'Admin'].entries()) {
    await click(page, index + 1 + '. ' + role)
    const preview = page.getByAltText(role + ' interface preview')
    await preview.scrollIntoViewIfNeeded()
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBeTruthy()
  }
  const admin = await staff(browser, 'ADMIN'),
    kitchen = await staff(browser, 'KITCHEN'),
    waiter = await staff(browser, 'WAITER')
  await expect(admin.locator('.kpis')).toBeVisible()
  const before = await admin.locator('.kpis h2').first().innerText()
  await page.goto(url)
  await page.getByLabel('Your name').fill('Arbaz')
  await click(page, 'Join table')
  await expect(page.locator('.dish')).toHaveCount(30)
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')))
  await expect
    .poll(() =>
      page.evaluate(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0)),
    )
    .toBeTruthy()
  await shot(page, 'GUEST')
  await resize(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'mobile')
  await page.getByLabel('Veg only').check()
  await expect(page.locator('.dish').filter({ hasText: 'Butter Chicken' })).toHaveCount(0)
  await add(page, 'Margherita Pizza')
  const number = await order(page)
  const ticket = kitchen.locator('.ticket').filter({ hasText: number })
  await expect(ticket).toHaveCount(1, { timeout: 17000 })
  await shot(kitchen, 'KITCHEN')
  for (const [button, status] of [
    ['Accept order', 'ACCEPTED'],
    ['Start preparation', 'PREPARING'],
    ['Mark ready', 'READY'],
  ]) {
    await ticket.getByText(button, { exact: true }).click()
    await expect(page.locator('.badge').filter({ hasText: status })).toBeVisible()
  }
  await expect(waiter.locator('.tableCard').filter({ hasText: 'Table 07' })).toContainText(
    'Ready to serve',
  )
  await shot(waiter, 'WAITER')
  console.log('Kitchen verified')
  await waiter.locator('.tableCard').filter({ hasText: 'Table 07' }).click()
  await click(waiter, 'Mark served')
  await expect(page.locator('.badge').filter({ hasText: 'SERVED' })).toBeVisible()
  await click(page, 'Waiter')
  await page.locator('select[name=kind]').selectOption('Bill request')
  await click(page, 'Send request')
  await click(waiter, 'Acknowledge')
  await click(waiter, 'Complete request')
  console.log('Assistance verified')
  await click(page, 'Bill')
  await page.getByLabel('Simulation result').selectOption('FAILED')
  await page.getByText(/Simulate payment/).click()
  await click(page, 'Confirm')
  await expect(page.getByText(/UPI · FAILED/)).toBeVisible()
  await page.getByLabel('Simulation result').selectOption('SUCCESS')
  await page.getByText(/Simulate payment/).click()
  await click(page, 'Confirm')
  await expect(page.getByText('Rate your visit')).toBeVisible()
  console.log('Payment verified')
  const downloading = page.waitForEvent('download')
  await click(page, 'Download demo invoice')
  const pdf = await downloading
  expect(
    fs
      .readFileSync(await pdf.path())
      .subarray(0, 4)
      .toString(),
  ).toBe('%PDF')
  for (const label of ['Overall', 'Food', 'Service', 'Margherita Pizza'])
    await page.getByRole('combobox', { name: label, exact: true }).selectOption('5')
  await click(page, 'Submit feedback')
  await expect(page.getByText(/Paid in full/)).toBeVisible()
  await click(waiter, 'Close table')
  await click(waiter, 'Confirm')
  await expect(page.getByText(/Visit ended/)).toBeVisible()
  await expect(admin.locator('.kpis h2').first()).not.toHaveText(before)
  await shot(admin, 'ADMIN')
  for (const p of [kitchen, waiter, admin]) {
    await resize(p)
    await p.close()
  }
})
async function staffApi(browser: Browser, role: string) {
  const p = await browser.newPage()
  await p.goto(base + '/logo.svg')
  const r = await p.request.post(base + '/api/v1/auth/login', { data: { demo: role } })
  const auth = (await r.json()).data
  await p.evaluate((a) => sessionStorage.setItem('user', JSON.stringify(a)), auth)
  return p
}
async function setStatus(p: Page, id: string, status: string) {
  const r = await api(p, '/orders/' + id + '/status', 'PATCH', { status })
  expect(r.status(), await r.text()).toBe(200)
}
async function finish(admin: Page, id: string) {
  for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'SERVED']) await setStatus(admin, id, status)
}
test('B · shared cart, item, equal, partial, failed, duplicate and final payments', async ({
  browser,
}) => {
  const admin = await staffApi(browser, 'ADMIN')
  const a = await join(browser, admin, '04', 'Ana'),
    b = await join(browser, admin, '04', 'Ben')
  const early = await join(browser, admin, '04', 'Lee')
  const visit = await get(early, '/cart')
  expect((await api(early, '/sessions/' + visit.id + '/leave', 'POST')).status()).toBe(200)
  await early.close()
  await expect(a.getByText(/At your table/)).not.toContainText('Lee')
  await add(a, 'Margherita Pizza')
  await expect(b.locator('.dock b')).toHaveText('1', { timeout: 15000 })
  await add(b, 'Cold Coffee')
  await expect(a.locator('.dock b')).toHaveText('2', { timeout: 15000 })
  await b.locator('.dock button').nth(1).click()
  await expect(b.getByText(/Margherita Pizza/)).toBeVisible()
  const number = await order(a)
  await click(b, 'Orders')
  await expect(b.locator('code')).toHaveText(number)
  const [o] = await get(a, '/orders')
  expect((await get(b, '/orders')).length).toBe(1)
  await finish(admin, o.id)
  const billPath = '/bills/' + o.session
  const byItem = await get(a, billPath)
  expect(byItem.shares.map((s: { amount: number }) => s.amount)).toEqual([31395, 15645])
  await click(a, 'Bill')
  await click(a, 'Split equally')
  await expect.poll(async () => (await get(b, billPath)).mode).toBe('EQUAL')
  const charge = { amount: 10000, method: 'UPI', result: 'SUCCESS' }
  const key = randomUUID()
  for (let i = 0; i < 2; i++)
    expect((await api(a, '/payments/simulate', 'POST', charge, key)).status()).toBe(200)
  expect((await get(a, billPath)).paid).toBe(10000)
  expect((await api(a, billPath + '/split', 'POST', { mode: 'ITEMS' })).status()).toBe(409)
  expect(
    (await api(a, '/payments/simulate', 'POST', { ...charge, amount: 30000 }, randomUUID())).status(),
  ).toBe(409)
  for (const [p, amount] of [
    [a, 13520],
    [b, 23520],
  ] as const)
    expect(
      (await api(p, '/payments/simulate', 'POST', { ...charge, amount }, randomUUID())).status(),
    ).toBe(200)
  expect((await get(b, billPath)).paid).toBe(47040)
  for (const p of [admin, a, b]) await p.close()
})
test('C · cross-table denial and closure revokes access across visits', async ({ browser }) => {
  const admin = await staffApi(browser, 'ADMIN')
  const a = await join(browser, admin, '03', 'Cia'),
    b = await join(browser, admin, '05', 'Dev')
  await add(a, 'Dal Makhani')
  await add(b, 'Mango Mojito')
  const first = await get(a, '/cart'),
    other = await get(b, '/cart')
  expect(first.cart[0].itemId).not.toEqual(other.cart[0].itemId)
  expect((await api(b, '/bills/' + first.id)).status()).toBe(403)
  expect((await api(a, '/sessions/' + other.id + '/participants')).status()).toBe(403)
  const old = await a.evaluate(() => JSON.parse(sessionStorage.user).access)
  expect((await api(admin, '/sessions/' + first.id + '/close', 'POST')).status()).toBe(409)
  await api(a, '/cart/items/' + first.cart[0].id, 'DELETE', { version: first.version })
  expect((await api(admin, '/sessions/' + first.id + '/close', 'POST')).status()).toBe(200)
  const table = (await get(admin, '/admin/tables')).tables.find(
    (t: { number: string }) => t.number === '03',
  )
  await api(admin, '/tables/' + table._id + '/clean', 'POST')
  const next = await join(browser, admin, '03', 'Eli')
  expect((await get(next, '/cart')).id).not.toEqual(first.id)
  expect(
    (
      await a.request.get(base + '/api/v1/cart', { headers: { Authorization: 'Bearer ' + old } })
    ).status(),
  ).toBe(401)
  for (const p of [admin, a, b, next]) await p.close()
})
test('D · simultaneous tabs submit one order and one total', async ({ browser, context }) => {
  const kitchen = await staffApi(browser, 'KITCHEN'),
    admin = await staffApi(browser, 'ADMIN')
  const a = await join(context, admin, '09', 'Ira')
  await add(a, 'Gulab Jamun')
  const b = await context.newPage()
  await b.goto(base + '/logo.svg')
  await b.evaluate((user) => (sessionStorage.user = user), await a.evaluate(() => sessionStorage.user))
  await b.goto(base + '/menu')
  await expect(b.locator('.dock b')).toHaveText('1')
  const { version, id } = await get(a, '/cart'),
    key = randomUUID()
  const replies = await Promise.all([a, b].map((p) => api(p, '/cart/submit', 'POST', { version }, key)))
  expect(replies.some((r) => r.status() === 201)).toBeTruthy()
  expect((await api(a, '/cart/submit', 'POST', { version }, key)).status()).toBe(201)
  const orders = await get(kitchen, '/orders?session=' + id)
  expect(orders).toHaveLength(1)
  expect((await get(b, '/bills/' + id)).total).toBe(13545)
  // Reuse a completed key after a second round, even with identical items.
  const line = orders[0].lines[0].item
  const addAnother = async () => {
    const current = await get(a, '/cart')
    const selection = {
      itemId: line.itemId,
      qty: 1,
      size: 'Regular',
      spice: 'Classic',
      note: '',
      extras: [],
      shared: false,
    }
    expect(
      (await api(a, '/cart/items', 'POST', { version: current.version, line: selection })).status(),
    ).toBe(200)
    return (await get(a, '/cart')).version
  }
  const second = await addAnother()
  expect((await api(a, '/cart/submit', 'POST', { version: second }, key)).status()).toBe(409)
  expect((await api(a, '/cart/submit', 'POST', { version: second }, randomUUID())).status()).toBe(201)
  const third = await addAnother()
  expect((await api(b, '/cart/submit', 'POST', { version: third }, key)).status()).toBe(409)
  const retained = await get(a, '/cart')
  expect(retained.cart).toHaveLength(1)
  expect(retained.pending).toBeUndefined()
  expect((await get(a, '/bills/' + id)).total).toBe(27090)
  expect(
    (await api(a, '/cart/submit', 'POST', { version: retained.version }, randomUUID())).status(),
  ).toBe(201)
  expect((await get(a, '/bills/' + id)).total).toBe(40635)
  for (const p of [admin, kitchen, b, a]) await p.close()
})
test('E · availability, price reconfirmation and safe recovery', async ({ browser }) => {
  const admin = await staffApi(browser, 'ADMIN')
  const a = await join(browser, admin, '10', 'Lia')
  await add(a, 'Fresh Lime Soda')
  const cart = await get(a, '/cart'),
    dish = cart.cart[0].itemId
  await api(admin, '/menu/' + dish + '/availability', 'PATCH', { available: false })
  await expect(a.locator('.dish')).toBeDisabled()
  await a.locator('.dock button').nth(1).click()
  await expect(a.getByText(/Please remove/)).toBeVisible()
  const r = await api(a, '/cart/submit', 'POST', { version: cart.version }, randomUUID())
  expect((await r.json()).error.code).toBe('MENU_ITEM_UNAVAILABLE')
  await api(admin, '/menu/' + dish + '/availability', 'PATCH', { available: true })
  const d = await get(admin, '/menu/' + dish)
  for (const k of ['_id', 'createdAt', 'updatedAt', '__v', 'restaurant']) delete d[k]
  d.price += 100
  expect((await api(admin, '/menu/' + dish, 'PATCH', d)).status()).toBe(200)
  expect(
    (await (await api(a, '/cart/submit', 'POST', { version: cart.version }, randomUUID())).json()).error
      .code,
  ).toBe('PRICE_CHANGED')
  const updated = await get(a, '/cart')
  expect(updated.cart).toHaveLength(1)
  expect(
    (await api(a, '/cart/submit', 'POST', { version: updated.version }, randomUUID())).status(),
  ).toBe(201)
  await a.close()
  await admin.close()
})
test('F · offline order reconciles on reconnect', async ({ browser }) => {
  const admin = await staffApi(browser, 'ADMIN')
  const a = await join(browser, admin, '11', 'Ria')
  await add(a, 'Cold Coffee')
  await order(a)
  const [o] = await get(a, '/orders')
  await a.context().setOffline(true)
  await setStatus(admin, o.id, 'ACCEPTED')
  await a.context().setOffline(false)
  await a.bringToFront()
  await expect(a.locator('.badge').filter({ hasText: 'ACCEPTED' })).toBeVisible()
  await expect(a.locator('code')).toHaveCount(1)
  await a.close()
  await admin.close()
})
test('G · Spring shutdown and retry', { tag: '@local' }, async ({ browser }) => {
  if (!local) return test.skip(true, 'Requires a locally managed Spring child')
  const admin = await staffApi(browser, 'ADMIN'),
    a = await join(browser, admin, '12', 'Sam')
  await add(a, 'Cold Coffee')
  await a.locator('.dock button').nth(1).click()
  await local.stopSpring()
  try {
    await expect.poll(async () => (await a.request.get(base + '/api/v1/health')).status()).toBe(503)
    await click(a, 'Place order')
    await click(a, 'Confirm')
    await expect(a.getByText(/Order service unavailable/)).toBeVisible()
    expect((await get(a, '/cart')).cart).toHaveLength(1)
  } finally {
    await local.startSpring()
  }
  await expect
    .poll(async () => (await a.request.get(base + '/api/v1/health')).status(), { timeout: 120000 })
    .toBe(200)
  await click(a, 'Confirm')
  await expect(a.getByText('Order placed', { exact: true })).toBeVisible()
  expect(await get(a, '/orders')).toHaveLength(1)
  await a.close()
  await admin.close()
})

test('H · lost reply after commit and retry', { tag: '@local' }, async ({ browser }) => {
  if (!local) return test.skip(true, 'Requires the local Spring test proxy')
  const admin = await staffApi(browser, 'ADMIN')
  const guest = await join(browser, admin, '03', 'Nia')
  await add(guest, 'Cold Coffee')
  const { id, version } = await get(guest, '/cart')
  const key = randomUUID()
  local.dropNextOrderReply()
  const failed = await api(guest, '/cart/submit', 'POST', { version }, key)
  expect(failed.status()).toBe(503)

  const pending = await get(guest, '/cart')
  expect(pending.pending).toBe(key)
  expect(pending.cart).toHaveLength(1)
  const billPath = '/bills/' + id
  const saved = await get(guest, billPath)
  expect(saved.total).toBe(15645)
  expect(saved.orders).toHaveLength(1)
  expect(saved.orders[0].id).toBe(key)
  const duplicate = await api(guest, '/cart/submit', 'POST', { version: pending.version }, randomUUID())
  expect(duplicate.status()).toBe(409)

  // A fresh page has to recover the operation key from the server.
  await guest.reload()
  await guest.locator('.dock button').nth(1).click()
  await click(guest, 'Retry order')
  await click(guest, 'Confirm')
  await expect(guest.locator('.modal code')).toHaveText(saved.orders[0].number)
  const cleared = await get(guest, '/cart')
  expect(cleared.cart).toEqual([])
  expect(cleared.pending).toBeUndefined()
  expect(await get(guest, '/orders')).toHaveLength(1)
  expect(await get(guest, billPath)).toEqual(saved)
  await guest.close()
  await admin.close()
})
