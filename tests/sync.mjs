// Two devices syncing through a stand-in for Google: npm run build && npm run test:sync
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const URL = 'http://localhost:4189/'
const server = spawn('npx', ['vite', 'preview', '--port', '4189', '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true })
const browser = await chromium.launch()
let failed = 0
const step = async (name, f) => { try { await f(); console.log('ok   ', name) } catch (e) { failed++; console.log('FAIL ', name, '\n', e.message.split('\n').slice(0, 6).join('\n')) } }

/** Just enough of the Drive API, with tokens that can be made to expire. */
const files = new Map()
let n = 0, good = new Set(), calls = 0
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const show = ({ body, ...f }) => f
const store = (id, name, body, createdTime) => { const f = { id, name, body, createdTime, md5Checksum: createHash('md5').update(body).digest('hex') }; files.set(id, f); return show(f) }
async function drive(route) {
  const r = route.request(), u = new globalThis.URL(r.url()), json = (o, status = 200) => route.fulfill({ status, headers: cors, json: o })
  if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
  calls++
  if (!good.has((r.headers().authorization ?? '').slice(7))) return json({ error: { message: 'Invalid Credentials' } }, 401)
  const id = /files\/([^/]+)$/.exec(u.pathname)?.[1]
  if (u.pathname.endsWith('/about')) return json({ user: { emailAddress: 'someone@example.com' } })
  if (id && !files.has(id)) return json({ error: { message: 'File not found' } }, 404)
  if (r.method() === 'DELETE') { files.delete(id); return route.fulfill({ status: 204, headers: cors }) }
  if (r.method() === 'PATCH') { const f = files.get(id); return json(store(id, f.name, r.postDataBuffer(), f.createdTime)) }
  if (r.method() === 'POST') {
    const edge = Buffer.from(`--${/boundary=(.+)$/.exec(r.headers()['content-type'])[1]}`), b = r.postDataBuffer(), parts = []
    for (let at = b.indexOf(edge); ; ) { const next = b.indexOf(edge, at + 1); if (next < 0) break; const p = b.subarray(at + edge.length + 2, next - 2); parts.push(p.subarray(p.indexOf('\r\n\r\n') + 4)); at = next }
    const meta = JSON.parse(parts[0]); assert.deepEqual(meta.parents, ['appDataFolder'])
    return json(store(`f${++n}`, meta.name, parts[1], new Date().toISOString()))
  }
  if (id) return route.fulfill({ headers: cors, body: files.get(id).body })
  assert.equal(u.searchParams.get('spaces'), 'appDataFolder')
  return json({ files: [...files.values()].map(show) })
}
const script = `window.asked = []; window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: (p) => { window.asked.push(p); setTimeout(async () => o.callback({ access_token: await window.issue(), expires_in: 3599, scope: o.scope })) } }) } } }`

const errors = []
async function device(viewport) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block' })
  await ctx.exposeFunction('issue', () => { const t = `t${++n}`; good.add(t); return t })
  await ctx.route((u) => u.origin + '/' === URL && u.pathname === '/', async (route) => {
    const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()).replace(/(name="google-client-id" content=")[^"]*/, '$1test-client') })
  })
  await ctx.route('https://www.googleapis.com/**', drive)
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: script }))
  const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => errors.push(e.message))
  return { ctx, p }
}
try {
  for (let i = 0; i < 40; i++) { try { await fetch(URL); break } catch { await new Promise((r) => setTimeout(r, 250)) } }
  const a = await device({ width: 1280, height: 900 }), b = await device({ width: 390, height: 844 })
  const add = async (p, text) => { await p.goto(URL + '#tasks'); await p.getByLabel('New task').fill(text); await p.keyboard.press('Enter'); await p.getByText(text).first().waitFor() }

  await step('the first device connects and uploads', async () => {
    await a.p.goto(URL); await a.p.getByLabel('What should we call you?').fill('Ann'); await a.p.getByText('Choose my first habits').click(); await a.p.getByText('Plant 6 habits').click()
    await add(a.p, 'Water plants')
    await a.p.goto(URL + '#preferences'); await a.p.getByRole('button', { name: 'Connect Google Drive' }).click()
    await a.p.getByText('someone@example.com').waitFor(); await a.p.getByText(/In step/).waitFor()
    assert.equal(files.size, 1)
  })
  await step('a new phone skips setup and gets everything', async () => {
    await b.p.goto(URL); await b.p.getByRole('button', { name: /already have a planner/ }).click()
    await b.p.getByRole('heading', { name: /Ann$/ }).waitFor(); await b.p.goto(URL + '#tasks'); await b.p.getByText('Water plants').first().waitFor()
  })
  await step('a change on one shows up on the other by itself', async () => {
    await add(b.p, 'Call Sam'); await a.p.goto(URL + '#tasks'); await a.p.getByText('Call Sam').first().waitFor({ timeout: 40_000 })
  })
  await step('a photo comes across', async () => {
    await a.p.goto(URL + '#vision'); await a.p.getByRole('button', { name: /^Add|^Pin/ }).first().click()
    await a.p.locator('dialog input[type=file]').setInputFiles('public/icon-192.png'); await a.p.locator('dialog .vision-preview img').waitFor(); await a.p.locator('dialog .btn.primary').click()
    await a.p.goto(URL + '#preferences'); await a.p.getByRole('button', { name: 'Sync now' }).click(); await a.p.waitForTimeout(800)
    await b.p.goto(URL + '#preferences'); await b.p.getByRole('button', { name: 'Sync now' }).click(); await b.p.goto(URL + '#vision'); await b.p.locator('.polaroid img').waitFor()
  })
  await step('changes made offline are kept and sent later', async () => {
    await b.ctx.setOffline(true); await b.ctx.unroute('https://www.googleapis.com/**'); await add(b.p, 'Written on a plane'); await b.p.waitForTimeout(4000)
    await b.p.goto(URL + '#preferences'); await b.p.getByText(/can't be reached/).waitFor()
    await b.ctx.route('https://www.googleapis.com/**', drive); await b.ctx.setOffline(false); await b.p.getByText(/In step/).waitFor()
    await a.p.getByRole('button', { name: 'Sync now' }).click(); await a.p.goto(URL + '#tasks'); await a.p.getByText('Written on a plane').first().waitFor()
  })
  await step('when Google wants a new sign-in, one tap goes on', async () => {
    good.clear(); await add(a.p, 'After an hour'); await a.p.getByText('Sync is paused').waitFor()
    if (process.env.SHOTS) await a.p.screenshot({ path: `${process.env.SHOTS}/ask.png` })
    await a.p.getByRole('button', { name: 'Reconnect' }).click(); await a.p.getByText('Sync is paused').waitFor({ state: 'detached' })
    assert.deepEqual(await a.p.evaluate(() => window.asked.at(-1)), { prompt: '', login_hint: 'someone@example.com' })
    await b.p.reload(); await b.p.getByRole('button', { name: 'Reconnect' }).first().click(); await b.p.goto(URL + '#tasks'); await b.p.getByText('After an hour').first().waitFor()
  })
  await step('idle devices stop uploading', async () => {
    for (const { p } of [a, b, a, b]) { await p.goto(URL + '#preferences'); await p.getByRole('button', { name: 'Sync now' }).click(); await p.waitForTimeout(700) }
    const was = JSON.stringify([...files.values()].map(show)); for (const { p } of [a, b]) { await p.getByRole('button', { name: 'Sync now' }).click(); await p.waitForTimeout(700) }
    assert.equal(JSON.stringify([...files.values()].map(show)), was)
    if (process.env.SHOTS) for (const [k, { p }] of Object.entries({ a, b })) { await p.getByRole('heading', { name: 'Automatic sync' }).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOTS}/${k}.png` }) }
  })
  await step('erasing one device leaves Drive and the other alone', async () => {
    await b.p.getByRole('button', { name: 'Erase everything' }).click(); await b.p.locator('dialog').getByRole('button', { name: 'Erase everything' }).click()
    await b.p.getByLabel('What should we call you?').waitFor(); await b.p.waitForTimeout(500); assert.ok(files.size >= 3)
    if (process.env.SHOTS) await b.p.screenshot({ path: `${process.env.SHOTS}/welcome.png` })
    await a.p.getByRole('button', { name: 'Sync now' }).click(); await a.p.goto(URL + '#tasks'); await a.p.getByText('Water plants').first().waitFor()
  })
  await step('sample data never reaches Drive', async () => {
    await b.p.getByText('Look around with sample').click(); await b.p.goto(URL + '#preferences'); await b.p.getByText(/looking at sample data/).waitFor()
    assert.equal(await b.p.getByRole('button', { name: 'Connect Google Drive' }).count(), 0)
  })
  await step('turning off can delete the Drive copy, and the device keeps its data', async () => {
    await a.p.goto(URL + '#preferences'); await a.p.getByRole('button', { name: 'Turn off sync' }).click(); await a.p.getByRole('button', { name: /delete Drive copy/ }).click()
    await a.p.getByRole('button', { name: 'Connect Google Drive' }).waitFor(); assert.equal(files.size, 0)
    const was = calls; await add(a.p, 'Only here'); await a.p.waitForTimeout(4000); assert.equal(calls, was); await a.p.getByText('Water plants').first().waitFor()
  })
  await step('no page errors', async () => assert.deepEqual(errors, []))
} finally { await browser.close(); process.kill(-server.pid) }
process.exit(failed ? 1 : 0)
