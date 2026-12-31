// Walks the built app in a real browser: npm run build && npm run test:e2e
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const URL = 'http://localhost:4188/'
const server = spawn('npx', ['vite', 'preview', '--port', '4188', '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true })
const browser = await chromium.launch()
let failed = 0
const step = async (name, f) => { try { await f(); console.log('ok   ', name) } catch (e) { failed++; console.log('FAIL ', name, '\n', e.message.split('\n').slice(0, 6).join('\n')) } }
try {
  for (let i = 0; i < 40; i++) { try { await fetch(URL); break } catch { await new Promise((r) => setTimeout(r, 250)) } }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true })
  const p = await ctx.newPage()
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  /** A labelled select; its options would otherwise count as part of the label. */
  const field = (name) => p.locator(`.field:has(> span:text-is("${name}")) select`)
  const settle = () => p.waitForTimeout(300)

  await step('sets up with picked habits', async () => {
    await p.goto(URL)
    await p.getByLabel('What should we call you?').fill('Test')
    await p.getByText('Choose my first habits').click()
    await p.getByText('Plant 6 habits').click()
    await p.getByRole('heading', { name: /Test$/ }).waitFor()
    assert.equal(await p.locator('.tile:not(.new)').count(), 6)
  })
  await step('a tap blooms, undo takes it back, and it survives a reload', async () => {
    const tile = p.locator('.tap[aria-label^="Gym"]')
    await tile.click()
    assert.equal(await tile.getAttribute('aria-pressed'), 'true')
    await p.getByRole('button', { name: 'Undo' }).click()
    assert.equal(await tile.getAttribute('aria-pressed'), 'false')
    await tile.click(); await settle(); await p.reload()
    assert.equal(await tile.getAttribute('aria-pressed'), 'true')
  })
  await step('pouring and dragging fill the glass and the water habit', async () => {
    await p.getByText('Pour a glass').click()
    await p.locator('.tap[aria-label="Drink water, 1 / 8 glasses"]').waitFor()
    await p.waitForTimeout(1700)
    const box = await p.locator('.grab').boundingBox()
    await p.mouse.move(box.x + 20, box.y + box.height * 0.8); await p.mouse.down(); await p.mouse.move(box.x + 20, box.y + box.height * 0.45, { steps: 6 }); await p.mouse.up()
    const n = +(await p.locator('.grab').getAttribute('aria-valuenow'))
    assert.ok(n >= 4 && n <= 6, `got ${n}`)
  })
  await step('dragging the moon logs sleep', async () => {
    const box = await p.locator('.arc').boundingBox()
    const k = box.width / 260
    await p.locator('.arc').scrollIntoViewIfNeeded()
    const b = await p.locator('.arc').boundingBox()
    await p.mouse.move(b.x + 40 * k, b.y + 118 * k); await p.mouse.down(); await p.mouse.move(b.x + 130 * k, b.y + 28 * k, { steps: 8 }); await p.mouse.up()
    assert.equal(await p.locator('.arc').getAttribute('aria-valuenow'), '6')
  })
  await step('a finger on the moon or the glass sets it without scrolling the page', async () => {
    const cdp = await ctx.newCDPSession(p); const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    for (const [handle, slider, dy] of [['.moon-handle', '.arc', 60], ['.grab', '.grab', -50]]) {
      const h = p.locator(handle); await h.scrollIntoViewIfNeeded(); await p.locator('main').evaluate((m) => m.scrollBy(0, 80)); await settle()
      const at = () => p.locator('main').evaluate((m) => m.scrollTop); const value = () => p.locator(slider).getAttribute('aria-valuenow')
      const b = await h.boundingBox(); const [x, y, top, was] = [b.x + b.width / 2, b.y + b.height / 2, await at(), await value()]
      await touch('touchStart', x, y); for (let i = 1; i <= 8; i++) await touch('touchMove', x + (handle === '.grab' ? 0 : 8 * i), y + (dy * i) / 8); await touch('touchEnd'); await settle()
      assert.equal(await at(), top, `${handle} scrolled`); assert.notEqual(await value(), was, `${handle} stayed`)
    }
  })
  await step('quick add reads a day and time', async () => {
    await p.locator('.tab-add').click()
    await p.locator('.quick-input').fill('Dentist tomorrow 3pm')
    await p.locator('.chip', { hasText: 'Tomorrow, 3:00' }).waitFor()
    await p.keyboard.press('Enter')
    await p.goto(URL + '#calendar')
    await p.locator('.month-grid button[aria-label*="1 task"]').click()
    await p.locator('.task-main', { hasText: 'Dentist' }).waitFor()
  })
  await step('the calendar shows a day, three days or a week by the hour', async () => {
    const view = (n) => p.getByRole('group', { name: 'View' }).getByRole('button', { name: n, exact: true }).click()
    for (const [n, count] of [['3 days', 3], ['Week', 7], ['Day', 1]]) { await view(n); assert.equal(await p.locator('.hg-col').count(), count) }
    await p.locator('.hg-block', { hasText: 'Dentist' }).waitFor()
    await p.locator('.hg-col').evaluate((el) => { el.closest('.hg-scroll').scrollTop = 0 }); await p.locator('.hg-col').click({ position: { x: 100, y: 52 * 2.6 } })
    await p.getByRole('heading', { name: /at 2:30/ }).waitFor(); await p.locator('dialog .quick-input').fill('Night shift for 45 minutes'); await p.keyboard.press('Enter')
    await p.getByRole('button', { name: /Night shift, 2:30.*3:15/ }).waitFor()
    await p.getByRole('button', { name: 'Next day' }).click(); assert.equal(await p.locator('.hg-block').count(), 0)
    await p.reload(); assert.equal(await p.locator('.hg-col').count(), 1); await view('Month'); await p.locator('.month-grid').waitFor()
  })
  await step('journal keeps every keystroke', async () => {
    await p.goto(URL + '#journal')
    await p.getByRole('button', { name: 'Good', exact: true }).click()
    await p.getByLabel('On your mind').pressSequentially('A quiet day', { delay: 5 })
    await settle(); await p.reload()
    assert.equal(await p.getByLabel('On your mind').inputValue(), 'A quiet day')
  })
  await step('goals, money, books and notes can be added', async () => {
    await p.goto(URL + '#goals')
    await p.getByText('New goal').click()
    await p.getByLabel('Goal', { exact: true }).fill('Run 10k'); await p.getByLabel('Milestones, one per line').fill('5k\n8k'); await p.getByRole('button', { name: 'Save' }).click()
    await p.getByText('0 of 2 milestones').click(); await p.getByRole('checkbox', { name: '5k' }).click(); await p.getByText('1 of 2 milestones').first().waitFor(); await p.keyboard.press('Escape')
    await p.goto(URL + '#money')
    await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByLabel('Amount').fill('12.5'); await p.getByRole('button', { name: 'Save' }).click(); await p.getByText('$12.50').first().waitFor()
    await p.goto(URL + '#library')
    await p.getByRole('button', { name: 'Add a book' }).click(); await p.getByLabel('Title').fill('Emma'); await p.getByRole('button', { name: 'Save' }).click(); await p.locator('.cover', { hasText: 'Emma' }).waitFor()
    await p.goto(URL + '#notes')
    await p.getByRole('button', { name: 'New note' }).click(); await p.getByRole('textbox', { name: 'Note', exact: true }).fill('Kept on close'); await p.getByRole('button', { name: 'Close' }).click(); await p.getByText('Kept on close').waitFor()
  })
  await step('a repeating task comes back, and undo takes the next one away', async () => {
    await p.goto(URL + '#tasks')
    await p.getByLabel('New task').fill('Water plants every day !high #home /Flat'); await p.locator('.chip', { hasText: 'New bucket: Flat' }).waitFor(); await p.keyboard.press('Enter')
    const box = p.getByRole('checkbox', { name: 'Water plants' })
    await box.click(); await p.getByText('back tomorrow').waitFor()
    await p.locator('.group', { hasText: 'Tomorrow' }).getByText('Water plants').waitFor()
    await p.getByRole('button', { name: 'Undo' }).click(); await settle()
    assert.equal(await box.count(), 1)
    await p.locator('.group', { hasText: 'Today' }).getByText('Water plants').waitFor()
    await p.reload(); await box.waitFor()
  })
  await step('subtasks, a goal and a habit stay connected to a task', async () => {
    await p.getByLabel('New task').fill('Trip: book flights, pack bag'); await p.keyboard.press('Enter')
    await p.getByRole('button', { name: 'Subtasks, 0 of 2 done' }).click(); await p.getByRole('checkbox', { name: 'Pack bag' }).click(); await p.getByRole('button', { name: 'Subtasks, 1 of 2 done' }).waitFor()
    await p.locator('.task-main', { hasText: 'Trip' }).first().click()
    await field('Goal').selectOption({ label: await p.locator('option', { hasText: 'Run 10k' }).textContent() }); await field('Habit').selectOption({ label: 'Read' })
    await p.getByRole('button', { name: 'Save' }).click()
    await p.getByRole('checkbox', { name: 'Trip' }).click(); await p.getByText('counted towards Read').waitFor()
    await p.goto(URL + '#today'); await p.locator('.tap[aria-label="Read, 1 / 20 pages"]').waitFor()
    await p.goto(URL + '#goals'); await p.locator('.goal-row', { hasText: 'Run 10k' }).click(); await p.locator('.sheet .task', { hasText: 'Trip' }).waitFor(); await p.keyboard.press('Escape')
  })
  await step('cards move on the board by mouse and by finger', async () => {
    await p.goto(URL + '#tasks'); await p.getByRole('button', { name: 'Board' }).click(); await p.setViewportSize({ width: 1000, height: 844 })
    const card = p.locator('.kcard', { hasText: 'Water plants' }); const col = (n) => p.locator(`[data-col="${n}"]`)
    const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + 40] }
    let [x, y] = await mid(card); await p.mouse.move(x, y); await p.mouse.down(); const [x2, y2] = await mid(col('doing')); await p.mouse.move(x2, y2 + 40, { steps: 6 }); await p.mouse.up()
    await col('doing').getByText('Water plants').waitFor(); assert.equal(await p.locator('dialog').count(), 0)
    const cdp = await ctx.newCDPSession(p); const touch = (type, a, b) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b }] })
    ;[x, y] = await mid(card); const [x3, y3] = await mid(col('todo'))
    await touch('touchStart', x, y); await p.waitForTimeout(400); for (let i = 1; i <= 6; i++) await touch('touchMove', x + ((x3 - x) * i) / 6, y + ((y3 + 40 - y) * i) / 6); await touch('touchEnd')
    await col('todo').getByText('Water plants').waitFor()
    await p.waitForTimeout(100) // a click right after a drop is ignored on purpose
    await card.locator('.task-main').click(); await p.locator('dialog').waitFor(); await p.keyboard.press('Escape'); await p.setViewportSize({ width: 390, height: 844 })
  })
  await step('a photo can go on the vision board', async () => {
    await p.goto(URL + '#vision')
    await p.getByRole('button', { name: 'Add a picture' }).click()
    await p.locator('input[type=file]').setInputFiles('public/icon-512.png'); await p.locator('.vision-preview img').waitFor()
    await p.getByRole('button', { name: 'Save' }).click(); await p.locator('.polaroid img').waitFor()
  })
  await step('a backup brings everything back after erasing', async () => {
    await p.goto(URL + '#preferences')
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save a backup' }).click()])
    const file = await d.path()
    await p.getByRole('button', { name: 'Erase everything' }).click(); await p.locator('dialog').getByRole('button', { name: 'Erase everything' }).click()
    await p.getByText('Plan your days softly').waitFor(); await p.reload(); await p.getByText('Plan your days softly').waitFor()
    await p.getByText('Choose my first habits').click(); await p.locator('.starters [aria-pressed=true]').first().waitFor()
    for (const b of await p.locator('.starters [aria-pressed=true]').all().then((x) => x.reverse())) await b.click()
    await p.getByText('Start with an empty garden').click(); await p.locator('.dash').waitFor()
    await p.goto(URL + '#preferences')
    await p.locator('input[type=file]').setInputFiles(file); await p.getByText('Backup merged').waitFor()
    await p.goto(URL + '#today'); assert.equal(await p.locator('.tile:not(.new)').count(), 6)
  })
  await step('two open tabs stay in step', async () => {
    const q = await ctx.newPage(); await q.goto(URL + '#today'); const t = '.tap[aria-label^="Skincare PM"]'
    const was = await q.locator(t).getAttribute('aria-pressed'); await p.locator(t).click()
    await q.locator(`${t}[aria-pressed="${was !== 'true'}"]`).waitFor(); await q.close()
  })
  await step('a reminder shows when its time comes', async () => {
    const q = await ctx.newPage(); 
    // Headless Chromium always blocks notifications, so record the call instead.
    await q.addInitScript(() => { Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); window.shown = []; ServiceWorkerRegistration.prototype.showNotification = async (t) => { window.shown.push(t) } })
    await q.clock.install({ time: new Date('2027-03-10T10:00:00') }); await q.goto(URL + '#tasks')
    await q.clock.runFor(2000); await q.getByLabel('New task').fill('remind me to stretch at 10:05am'); await q.keyboard.press('Enter'); await q.clock.runFor(8000)
    await q.clock.runFor(4 * 60_000); assert.equal(await q.locator('.toast', { hasText: 'Stretch' }).count(), 0)
    for (let i = 0; i < 40 && !(await q.locator('.toast', { hasText: 'Stretch' }).count()); i++) await q.clock.runFor(2000)
    assert.equal(await q.locator('.toast', { hasText: 'Stretch' }).count(), 1)
    const shown = await q.evaluate(() => window.shown); assert.deepEqual(shown, ['Stretch'])
    await q.close()
  })
  await step('a task can be added from the Your day tile', async () => {
    await p.goto(URL + '#today'); await p.getByRole('button', { name: 'Add to your day' }).click(); await p.getByRole('textbox', { name: 'New task' }).fill('Stroll 9pm'); await p.locator('dialog').getByRole('button', { name: 'Add', exact: true }).click()
    await p.locator('.timeline .pin', { hasText: 'Stroll' }).waitFor()
  })
  await step('tiles are dragged by their handle, resized, colored and hidden', async () => {
    await p.setViewportSize({ width: 1300, height: 900 }); await p.goto(URL + '#today')
    const ids = () => p.locator('[data-tile]').evaluateAll((n) => n.map((x) => x.dataset.tile)); const first = await ids(); assert.equal(await p.locator('.grip').count(), first.length)
    const grip = async (id) => { const l = p.locator(`[data-tile="${id}"] .grip`); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    const [x, y] = await grip('tasks'); const w = await p.locator('[data-tile=timeline]').boundingBox(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(w.x + 300, w.y + 90, { steps: 12 }); await p.locator('.drag-chip').waitFor(); await p.waitForTimeout(250); await p.mouse.move(w.x + 340, w.y + 90, { steps: 4 }); await p.mouse.up()
    const now = await ids(); assert.equal(now.indexOf('tasks') < now.indexOf('timeline'), true, now.join()); assert.deepEqual([...now].sort(), [...first].sort()); assert.equal(await p.locator('dialog').count(), 0)
    const open = (id) => p.locator(`[data-tile="${id}"] .grip`).click(); const sheet = p.locator('dialog')
    await open('mood'); await sheet.getByRole('button', { name: 'Medium' }).click(); await sheet.getByRole('button', { name: 'Done' }).click()
    await open('goals'); await sheet.getByLabel('Tile color').fill('#ffe08a'); await sheet.getByRole('button', { name: 'Done' }).click(); await open('forest'); await sheet.getByRole('button', { name: 'Hide this tile' }).click()
    await p.locator('[data-tile=money] .grip').press('ArrowUp'); const last = (await ids()).at(-1); assert.notEqual(last, 'money')
    await p.reload(); await p.locator('.c-mood').waitFor(); assert.equal(await p.locator('.c-forest').count(), 0); assert.equal(await p.locator('.c-mood').evaluate((n) => n.style.getPropertyValue('--w')), '6'); assert.equal(await p.locator('.c-goals.tinted').count(), 1); assert.equal((await ids()).at(-1), last)
    await p.setViewportSize({ width: 390, height: 844 }); const cdp = await ctx.newCDPSession(p); const touch = (type, a, b) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b }] })
    const top = await ids(); const [a, b] = await grip(top[1]); await touch('touchStart', a, b); await touch('touchMove', a, b + 8); await p.waitForTimeout(250)
    const under = await p.locator(`[data-tile="${top[1]}"]`).boundingBox(); assert.equal(under.height, 74); assert.equal(Math.abs(under.y + 30 - b) < 25, true, `${under.y} ${b}`)
    for (let i = 1; i <= 6; i++) await touch('touchMove', a, b + 8 + i * 14); await p.waitForTimeout(100); await touch('touchEnd'); await p.locator('.drag-chip').waitFor({ state: 'detached' })
    assert.deepEqual((await ids()).slice(1, 3), [top[2], top[1]]); assert.equal(await p.locator('dialog').count(), 0)
    await p.goto(URL + '#preferences'); await p.getByRole('button', { name: 'Reset layout' }).click(); await p.goto(URL + '#today'); await p.locator('.dash').waitFor(); assert.deepEqual(await ids(), first)
  })
  await step('tiles are resized by their corner, on a computer and a phone', async () => {
    await p.setViewportSize({ width: 1300, height: 1000 }); await p.goto(URL + '#today'); await p.locator('.c-water').waitFor()
    const box = (id) => p.locator(`[data-tile="${id}"]`).boundingBox(); const corner = async (id) => { const l = p.locator(`[data-tile="${id}"] .corner`); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    const overlaps = () => p.locator('.cell').evaluateAll((n) => { const r = n.map((x) => x.getBoundingClientRect()); return r.flatMap((a, i) => r.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length })
    const pull = async (id, dx, dy) => { const [x, y] = await corner(id); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 8 }); await p.mouse.up() }
    assert.equal(await overlaps(), 0); const was = await box('breathe'); const column = (was.width + 14) / 4
    await pull('breathe', column * 2, 61); let now = await box('breathe'); assert.equal(Math.round((now.width + 14) / column), 6); assert.equal(Math.abs(now.height - was.height - 60) < 21, true, `${was.height} ${now.height}`); assert.equal(await overlaps(), 0)
    await pull('tasks', 0, -160); now = await box('tasks'); await p.reload(); await p.locator('.c-tasks').waitFor(); assert.equal((await box('tasks')).height, now.height); assert.equal(await overlaps(), 0)
    await p.locator('[data-tile=mood] .corner').press('ArrowDown'); assert.equal(await p.locator('.c-mood.sized').count(), 1)
    await p.locator('[data-tile=mood] .corner').dblclick(); assert.equal(await p.locator('.c-mood.sized').count(), 0)
    await p.setViewportSize({ width: 390, height: 844 }); assert.equal(await p.locator('.cell.sized').count(), 0)
    const cdp = await ctx.newCDPSession(p); const touch = (type, a, b) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b }] })
    const h = (await box('timeline')).height; const [a, b] = await corner('timeline'); await touch('touchStart', a, b); for (let i = 1; i <= 6; i++) await touch('touchMove', a, b - i * 12); await touch('touchEnd'); assert.equal(Math.abs(h - 72 - (await box('timeline')).height) <= 12, true)
    await p.goto(URL + '#preferences'); await p.getByRole('button', { name: 'Reset layout' }).click(); await p.goto(URL + '#today'); await p.locator('.dash').waitFor(); assert.equal(await p.locator('.sized').count(), 0)
  })
  await step('tiles follow the time of day, and a moved one keeps its place in that part', async () => {
    const c = await browser.newContext({ viewport: { width: 1300, height: 1000 } }); const q = await c.newPage(); q.setDefaultTimeout(6000)
    const top = () => q.locator('[data-tile]').evaluateAll((l) => l.map((x) => x.dataset.tile))
    const at = async (t) => { await q.clock.setFixedTime(new Date(`2026-12-30T${t}:00`)); await q.reload(); await q.locator('.dash').waitFor(); return top() }
    await q.clock.setFixedTime(new Date('2026-12-30T08:00:00')); await q.goto(URL); await q.getByText('Look around with sample').click(); await q.locator('.dash').waitFor()
    const usual = await top(); assert.equal(usual[0], 'habits')
    await q.goto(URL + '#preferences'); await q.getByText('Follow the time of day').click(); await q.goto(URL + '#today'); await q.locator('.dash').waitFor()
    assert.equal((await top())[0], 'sleep'); const noon = await at('13:00'); assert.deepEqual(noon.slice(0, 3).sort(), ['habits', 'tasks', 'water'])
    await q.locator('[data-tile=habits] .grip').focus(); await q.keyboard.press('ArrowRight'); await q.waitForTimeout(200); const now = await top(); assert.deepEqual(now.slice(0, 2), [noon[1], noon[0]]); assert.deepEqual(now.slice(2), noon.slice(2))
    assert.equal((await at('08:00'))[0], 'sleep'); assert.deepEqual(await at('13:30'), now)
    await q.goto(URL + '#preferences'); await q.getByRole('button', { name: 'Set priorities' }).click(); await q.getByRole('button', { name: 'Evening' }).click()
    await q.getByRole('slider', { name: 'Money' }).fill('4'); for (const n of ['Habits']) await q.getByRole('slider', { name: n }).fill('0'); await q.getByRole('button', { name: 'Done' }).click()
    await q.goto(URL + '#today'); assert.equal((await at('18:00'))[0], 'money')
    // Someone looking at the page while the evening ends keeps their layout; coming back brings the new one.
    await q.clock.setFixedTime(new Date('2026-12-30T22:30:00')); await q.waitForTimeout(200); assert.equal((await top())[0], 'money')
    await q.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await q.waitForTimeout(200); assert.notEqual((await top())[0], 'money'); await c.close()
  })
  await step('a color scheme stays, and a clashing one is kept readable', async () => {
    const v = (n) => p.evaluate((x) => getComputedStyle(document.documentElement).getPropertyValue(x).trim(), n)
    await p.goto(URL + '#preferences'); await p.getByRole('button', { name: 'Paper' }).click(); assert.equal(await v('--card'), '#fffcf5')
    await p.getByLabel('Text', { exact: true }).fill('#fff8e0'); await p.getByText('slightly lighter or darker').waitFor(); assert.notEqual(await v('--page-ink'), '#fff8e0')
    await p.reload(); await p.locator('.schemes').waitFor(); assert.equal(await v('--card'), '#fffcf5'); await p.getByRole('button', { name: 'Twilight' }).click(); assert.equal(await v('--card'), '#1b1c24')
  })
  await step('everything moves to another device through the camera', async () => {
    await p.goto(URL + '#preferences'); await p.getByRole('button', { name: 'Move to another device' }).click(); await p.getByText('Send from this device').click(); await p.locator('.qr svg').waitFor()
    const other = await browser.newContext({ viewport: { width: 390, height: 844 } }); const q = await other.newPage(); q.setDefaultTimeout(30_000)
    // Stands in for the camera: draws the other screen's codes tilted, slightly blurred and dim.
    await q.addInitScript(() => {
      const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }); const g = c.getContext('2d')
      window.film = async (svg) => { const i = new Image(); i.src = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg width="560" height="560" ')], { type: 'image/svg+xml' })); await i.decode(); g.filter = 'none'; g.fillStyle = '#4a4d55'; g.fillRect(0, 0, 1280, 720); g.save(); g.translate(655, 350); g.rotate(0.07); g.filter = 'blur(0.9px) brightness(.8)'; g.fillStyle = '#fff'; g.fillRect(-300, -300, 600, 600); g.drawImage(i, -280, -280); g.restore() }
      navigator.mediaDevices.getUserMedia = async () => c.captureStream(30)
    })
    await q.goto(URL); await q.getByText('Choose my first habits').click(); await q.getByText(/^Plant \d/).click(); await q.locator('.dash').waitFor(); await q.goto(URL + '#preferences')
    await q.getByRole('button', { name: 'Move to another device' }).click(); await q.getByText('Receive on this device').click(); await q.locator('.scan').waitFor()
    const began = Date.now(); let films = 0
    while (Date.now() - began < 40_000 && await q.locator('.scan').count()) { await q.evaluate((s) => window.film(s), await p.locator('.qr').innerHTML()); films++; await p.waitForTimeout(60) }
    console.log(`      ${films} codes filmed in ${Math.round((Date.now() - began) / 1000)} s`)
    await q.goto(URL + '#tasks'); await q.getByText('Water plants').first().waitFor(); await other.close()
    await p.keyboard.press('Escape'); await p.goto(URL + '#today')
  })
  await step('a new device can start from a backup, with looks and photos kept', async () => {
    const saved = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('planner', 1); q.onsuccess = () => { const g = q.result.transaction('records').objectStore('records').getAll(); g.onsuccess = () => ok(g.result.map(({ table, rec }) => ({ table, rec }))) } }))
    saved.push({ table: 'visions', rec: { id: 'photo', caption: 'Sea', art: null, order: 0, createdAt: 1, updatedAt: 1, image: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' } })
    const other = await browser.newContext(); const q = await other.newPage(); q.setDefaultTimeout(6000)
    await q.goto(URL); await q.locator('.welcome input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'planner', version: 1, records: saved })) })
    await q.locator('.dash').waitFor().catch(async (e) => { throw new Error(await q.locator('body').innerText()) }); await q.goto(URL + '#vision'); await q.locator('.polaroid img').first().waitFor(); await other.close()
  })
  await step('opens offline', async () => {
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500)
    await ctx.setOffline(true); await p.reload(); await p.locator('.dash').waitFor(); await ctx.setOffline(false)
  })
  await step('no page is wider than the screen', async () => {
    for (const width of [360, 820, 1440]) {
      await p.setViewportSize({ width, height: 800 })
      for (const x of ['today', 'tasks', 'calendar', 'goals', 'journal', 'library', 'money', 'vision', 'notes', 'reset', 'area-mind', 'preferences']) {
        await p.goto(URL + '#' + x); await p.waitForTimeout(60)
        if (x === 'calendar') { const v = ['Day', '3 days', 'Week'][[360, 820, 1440].indexOf(width)]; await p.getByRole('button', { name: v, exact: true }).click(); await p.waitForTimeout(60) }
        assert.ok(await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth <= m.clientWidth && document.documentElement.scrollWidth <= innerWidth }), `${x} at ${width}`)
      }
    }
  })
  await step('keeps the Android widgets up to date and brings their taps in', async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const w = await phone.newPage()
    w.setDefaultTimeout(6000)
    // Android's side of the app, as far as the widgets use it.
    await w.addInitScript(() => {
      const kept = window.kept = { taps: [], updates: [], pictures: {}, target: null, listeners: {} }
      const answers = {
        taps: () => ({ taps: JSON.stringify(kept.taps) }),
        update: ({ data, done }) => { kept.updates.push(JSON.parse(data)); kept.taps = kept.taps.filter((t) => t.n > done) },
        pictures: () => ({ keys: Object.keys(kept.pictures) }),
        savePicture: ({ key, data }) => { kept.pictures[key] = data },
        keepPictures: ({ keys }) => { for (const k of Object.keys(kept.pictures)) if (!keys.includes(k)) delete kept.pictures[k] },
        opened: () => { const target = kept.target; kept.target = null; return { target } },
        add: ({ kind }) => { kept.added = kind; return { asked: true } },
      }
      window.androidBridge = { postMessage: (text) => {
        const m = JSON.parse(text)
        if (m.pluginId !== 'Widgets') return
        if (m.methodName === 'addListener') { kept.listeners[m.options.eventName] = m; return }
        const data = answers[m.methodName](m.options)
        setTimeout(() => window.Capacitor.fromNative({ ...m, save: false, success: true, data }))
      } }
      window.tellWidgets = (name) => window.Capacitor.fromNative({ ...kept.listeners[name], save: true, success: true, data: {} })
      window.Capacitor = { PluginHeaders: [{ name: 'Widgets', methods: [...Object.keys(answers).map((name) => ({ name, rtype: 'promise' })), { name: 'addListener' }, { name: 'removeListener' }] }] }
    })
    await w.addInitScript({ path: 'node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js' })
    const last = (f) => w.waitForFunction(f)
    await w.goto(URL)
    await last(() => kept.updates.at(-1)?.ready === false)
    await w.getByLabel('What should we call you?').fill('Test')
    await w.getByText('Choose my first habits').click()
    await w.getByText('Plant 6 habits').click()
    await last(() => kept.updates.at(-1)?.ready && kept.updates.at(-1).linked.water && Object.keys(kept.pictures).length >= 12)
    const tap = (n, t) => w.evaluate(([n, t]) => {
      const d = kept.updates.at(-1)
      kept.taps.push({ n, at: Date.now(), day: Object.keys(d.days).sort()[0], id: d.linked.water, ...t })
      tellWidgets('tap')
    }, [n, t])
    await tap(1, { type: 'add', value: 1 })
    await tap(2, { type: 'add', value: 1 })
    await last(() => { const d = kept.updates.at(-1); return !kept.taps.length && Object.values(d.habits[d.linked.water].values)[0] === 2 })
    await w.getByText('2 of 8').first().waitFor()
    // The same tap again, as after a crash before the widgets heard back: it must not count twice.
    await tap(2, { type: 'add', value: 1 })
    await last(() => !kept.taps.length)
    assert.equal(await w.getByText('2 of 8').count() > 0, true)
    await w.evaluate(() => { kept.target = 'add'; tellWidgets('open') })
    await w.locator('dialog, [role=dialog]').first().waitFor()
    await w.evaluate(() => { kept.target = 'today/breathe'; tellWidgets('open') })
    await w.getByLabel('Stop breathing exercise').waitFor()
    await w.goto(`${URL}#preferences`)
    await w.getByRole('heading', { name: 'Home screen widgets' }).waitFor()
    await w.locator('.widget-picks').getByRole('button', { name: 'Sleep' }).click()
    await last(() => kept.added === 'sleep')
    await w.locator('.widget-picks').screenshot({ path: '/tmp/picks.png' })
    await phone.close()
  })
  await step('no errors in the console', async () => assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []))
} finally {
  await browser.close()
  process.kill(-server.pid)
}
process.exit(failed ? 1 : 0)
