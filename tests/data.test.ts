import { describe, expect, it } from 'vitest'
import { addDays, startOfWeek, fromDay } from '../src/data/dates'
import { beam, Catcher, fromText, pack, toText, unpack } from '../src/data/beam'
import { arranged, moved, orderIn, partAt, placed, rankOf, TILE_IDS } from '../src/data/tiles'
import { contrast, DEFAULT_SCHEME, SCHEMES, schemeVars, wasAdjusted } from '../src/ui/theme'
import { parseExpense, parseTask } from '../src/data/parse'
import { dayScore, levelFor, overallStreak, streak, xpByDay } from '../src/data/stats'
import { applyChanges, getState, merge } from '../src/data/store'
import { TASK_DEFAULTS } from '../src/data/defaults'
import { layout, part } from '../src/data/hours'
import { remindersFrom } from '../src/data/tasks'
import { nextDay, nextTask } from '../src/data/repeat'
import { applyTap, widgetData, type WidgetTap } from '../src/data/widgets'
import { TABLES, type Change, type Task, type Habit, type Repeat, type Settings, type State } from '../src/data/types'

const NOW = '2026-12-25' // a Friday
const blank = () => Object.fromEntries(TABLES.map((t) => [t, {}])) as unknown as State
const habit = (p: Partial<Habit> = {}): Habit => ({
  id: 'h', createdAt: fromDay('2026-01-01').getTime(), updatedAt: 1, name: 'H', icon: 'sun', color: 'blue', flower: 'daisy', area: 'health',
  kind: 'check', target: 1, unit: '', freq: 'daily', days: [], order: 0, ...p,
})
const withLogs = (h: Habit, days: string[], value = h.target) => {
  const s = blank()
  s.habits[h.id] = h
  for (const day of days) s.logs[`${h.id}:${day}`] = { id: `${h.id}:${day}`, habitId: h.id, day, value, createdAt: 1, updatedAt: 1 }
  return s
}

describe('dates', () => {
  it('crosses months, leap days and clock changes', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
  })
  it('finds the week start for either setting', () => {
    expect(startOfWeek('2026-12-27', 1)).toBe('2026-12-21')
    expect(startOfWeek('2026-12-27', 0)).toBe('2026-12-27')
  })
})

describe('quick add', () => {
  it.each([
    ['Dentist tomorrow 3pm', 'Dentist', '2026-12-26', '15:00'],
    ['Call Sam at 12am', 'Call Sam', NOW, '00:00'],
    ['Review 14:30 today', 'Review', NOW, '14:30'],
    ['Gym friday', 'Gym', '2027-01-01', null],
    ['Pay rent on 1 jan', 'Pay rent', '2027-01-01', null],
    ['Buy milk', 'Buy milk', null, null],
    ['Buy sun cream', 'Buy sun cream', null, null],
    ['March plan', 'March plan', null, null],
    ['Read 30 pages', 'Read 30 pages', null, null],
    ['Party 31 feb', 'Party 31 feb', null, null],
  ])('%s', (text, title, day, time) => expect(parseTask(text, NOW)).toMatchObject({ title, day, time }))
  it('reads expenses', () => {
    expect(parseExpense('12.50 lunch')).toEqual({ amount: 12.5, note: 'lunch', category: 'Eating out' })
    expect(parseExpense('rent $1,200')).toEqual({ amount: 1200, note: 'rent', category: 'Bills' })
    expect(parseExpense('lunch')).toBeNull()
  })
})

describe('plain language tasks', () => {
  const p = (t: string, o = {}) => parseTask(t, NOW, o)
  it('reads everything at once', () => {
    expect(p('Pay rent every month on the 1st at 9am !high #bills #home /Flat remind me 30 min before', { buckets: ['Flat admin', 'Work'] })).toMatchObject({
      title: 'Pay rent', day: '2027-01-01', time: '09:00', priority: 3, tags: ['bills', 'home'], bucket: 'Flat admin', remind: 30,
      repeat: { every: 1, unit: 'month', dom: 1 },
    })
  })
  it('keeps deadlines apart from planned days', () => {
    expect(p('Tax return by 31 jan')).toMatchObject({ title: 'Tax return', due: '2027-01-31', day: null })
    expect(p('Write essay tomorrow due friday')).toMatchObject({ title: 'Write essay', day: '2026-12-26', due: '2027-01-01' })
    expect(p('Stand by me')).toMatchObject({ title: 'Stand by me', due: null })
  })
  it.each([
    ['Water plants every 3 days', { every: 3, unit: 'day' }, NOW],
    ['Standup every weekday 9:30', { unit: 'week', days: [1, 2, 3, 4, 5] }, NOW],
    ['Yoga every tue and thu', { unit: 'week', days: [2, 4] }, '2026-12-29'],
    ['Bins every other wednesday', { every: 2, unit: 'week', days: [3] }, '2026-12-30'],
    ['Backup weekly until 1 mar', { every: 1, unit: 'week', until: '2027-03-01' }, NOW],
    ['Haircut every 6 weeks after done', { every: 6, unit: 'week', fromDone: true }, NOW],
  ])('%s', (t, repeat, day) => expect(p(t)).toMatchObject({ repeat, day }))
  it('reads length, relative days, reminders and steps', () => {
    expect(p('Focus for 1.5 hours at 2pm')).toMatchObject({ title: 'Focus', minutes: 90, time: '14:00' })
    expect(p('Renew passport in 2 weeks')).toMatchObject({ title: 'Renew passport', day: '2027-01-08' })
    expect(p('remind me to call mum at 5')).toMatchObject({ title: 'Call mum', time: '17:00', remind: 0 })
    expect(p('Pack for Lisbon: passport, jacket and charger, book')).toMatchObject({ title: 'Pack for Lisbon', steps: ['Passport', 'Jacket and charger', 'Book'] })
  })
  it.each([
    'attend event tomorrow from 5pm to 9pm', 'tomorrow from 5pm to 9pm attend event', 'from 5 to 9pm attend event tomorrow', 'attend event from 5pm tomorrow to 9pm',
    '5-9pm tomorrow attend event', 'between 5 and 9 tomorrow evening attend event', 'attend event tomorrow 5 to 9', 'attend event tomorrow at 5pm for 4 hours',
    'for four hours attend event tomorrow at 5', 'until 9pm attend event tomorrow starting at 5', 'attend event tomorrow, it starts at 5pm and ends at 9pm', 'attend event 17:00-21:00 tomorrow',
  ])('reads a stretch of time in any order: %s', (t) => expect(p(t)).toMatchObject({ title: 'attend event', day: '2026-12-26', time: '17:00', minutes: 240 }))
  it.each([
    ['night shift friday 10pm to 6am', 'night shift', '22:00', 480],
    ['workshop 10-2pm saturday', 'workshop', '10:00', 240],
    ['meeting noon to 1 monday', 'meeting', '12:00', 60],
    ['yoga mondays and thursdays 6 to 7:30pm', 'yoga', '18:00', 90],
    ['attend a 4 hour event at 5pm', 'attend a 4 hour event', '17:00', 240],
    ['gym for an hour and a half at 7am', 'gym', '07:00', 90],
    ['1h30 deep work 2pm', 'deep work', '14:00', 90],
    ['drinks tonight at 8', 'drinks', '20:00', null],
    ['call Sam half past five', 'call Sam', '17:30', null],
    ['dinner friday evening', 'dinner', '18:00', null],
    ['meditate every morning for 10 minutes', 'meditate', '09:00', 10],
    ['leave until 9pm for 2 hours', 'leave', '19:00', 120],
  ])('%s', (t, title, time, minutes) => expect(p(t)).toMatchObject({ title, time, minutes }))
  it('counts from now, and treats "by 5pm" as a deadline', () => {
    expect(p('call Sam in 2 hours', { minute: 23 * 60 })).toMatchObject({ title: 'call Sam', day: '2026-12-26', time: '01:00' })
    expect(p('submit report by 5pm friday')).toMatchObject({ title: 'submit report', due: '2027-01-01', time: '17:00' })
    expect(p('Trip from 5 to 9 jan')).toMatchObject({ title: 'Trip from 5 to 9 jan', day: '2027-01-05', time: null })
  })
  it('keeps to the day being looked at unless another is named', () => {
    expect(p('Lunch 1pm', { minute: 800, day: '2026-12-30' }).day).toBe('2026-12-30')
    expect(p('Lunch 1pm tomorrow', { day: '2026-12-30' }).day).toBe('2026-12-26')
  })
  it('moves a time that has passed to tomorrow', () => expect(p('Call 9am', { minute: 800 }).day).toBe('2026-12-26'))
  it.each(['Email re: invoice', 'Buy 2 tickets', 'Read chapter 3 of Dune', 'Everyday carry review', 'Order #4 parts', 'Fix a/b test', 'Buy 2 to 3 lemons', 'Invite between 5 and 9 people', 'Swim 400 m', 'Watch 24 Hours', 'Morning walk', 'Find 9 to 5 job', 'Turn to page 5', 'One to one with Sam', 'Drive from Austin to Dallas', 'Buy a 3 m cable', 'Water plants every 2 hours'])('leaves "%s" alone', (t) =>
    expect(p(t)).toMatchObject({ title: t, day: null, due: null, time: null, repeat: null, steps: [], tags: [], bucket: null, priority: 0 }))
})

describe('repeating tasks', () => {
  const r = (x: Partial<Repeat>): Repeat => ({ every: 1, unit: 'day', days: [], dom: null, until: null, fromDone: false, ...x })
  it('comes back on the 31st after a short month', () => {
    const m = r({ unit: 'month', dom: 31 })
    expect(nextDay(m, '2027-01-31', '2027-01-31')).toBe('2027-02-28')
    expect(nextDay(m, '2027-02-28', '2027-02-28')).toBe('2027-03-31')
  })
  it('skips what was missed, and does not repeat the same day when done early', () => {
    expect(nextDay(r({}), '2026-12-20', NOW)).toBe('2026-12-26')
    expect(nextDay(r({ unit: 'week' }), '2026-12-28', NOW)).toBe('2027-01-04')
  })
  it('walks picked weekdays, also every second week', () => {
    expect(nextDay(r({ unit: 'week', days: [1, 5] }), NOW, NOW)).toBe('2026-12-28')
    expect(nextDay(r({ unit: 'week', every: 2, days: [1, 5] }), NOW, NOW)).toBe('2027-01-04')
  })
  it('ends, and counts from the day it was done when asked', () => {
    expect(nextDay(r({ until: NOW }), NOW, NOW)).toBeNull()
    expect(nextDay(r({ unit: 'week', every: 6, fromDone: true }), '2026-11-01', NOW)).toBe('2027-02-05')
  })
  it('moves the deadline along and clears the steps', () => {
    const t = { ...TASK_DEFAULTS, id: 'x', createdAt: 1, updatedAt: 1, title: 'T', day: NOW, due: '2026-12-27', repeat: r({ unit: 'week' }), steps: [{ id: 's', title: 'S', done: true }] }
    expect(nextTask(t, NOW)).toMatchObject({ id: 'x:2027-01-01', series: 'x', day: '2027-01-01', due: '2027-01-03', doneOn: null, steps: [{ done: false }] })
  })
})

describe('streaks', () => {
  it('does not break while today is still open', () => {
    const h = habit()
    expect(streak(withLogs(h, ['2026-12-23', '2026-12-24']), h, NOW)).toBe(2)
    expect(streak(withLogs(h, ['2026-12-23', NOW]), h, NOW)).toBe(1)
  })
  it('skips days the habit is not planned for', () => {
    const h = habit({ days: [1, 3, 5] })
    expect(streak(withLogs(h, ['2026-12-21', '2026-12-23', NOW]), h, NOW)).toBe(3)
  })
  it('counts weeks for weekly habits', () => {
    const h = habit({ freq: 'weekly' })
    expect(streak(withLogs(h, ['2026-12-08', '2026-12-20']), h, NOW)).toBe(2)
  })
  it('spends an earned freeze on a missed day', () => {
    const xp = new Map(Array.from({ length: 8 }, (_, i) => [addDays('2026-12-10', i), 10] as const))
    xp.set('2026-12-19', 10)
    expect(overallStreak(xp, '2026-12-19')).toEqual({ days: 9, freezes: 0 })
    expect(overallStreak(xp, '2026-12-22').days).toBe(0)
  })
})

it('gives XP once per week for a weekly habit', () => {
  const xp = xpByDay(withLogs(habit({ freq: 'weekly' }), ['2026-12-21', '2026-12-22']))
  expect([...xp.values()].reduce((a, b) => a + b, 0)).toBe(10)
})
it('levels up', () => {
  expect(levelFor(159)).toMatchObject({ level: 1, into: 159 })
  expect(levelFor(160)).toMatchObject({ level: 2, into: 0, size: 240 })
})
it('does not score days before a habit existed', () => {
  expect(dayScore(withLogs(habit(), []), '2025-12-31')).toBeNull()
  expect(dayScore(withLogs(habit(), []), '2026-02-01')).toBe(0)
})
it('merges by newest record and leaves the old state alone', () => {
  const c = (updatedAt: number, name: string) => ({ table: 'habits', rec: habit({ updatedAt, name }) }) as Change
  const a = merge(blank(), [c(5, 'new')]).next
  const b = merge(a, [c(3, 'old')])
  expect(b.next.habits.h.name).toBe('new')
  expect(b.applied).toHaveLength(0)
  expect(merge(a, [c(9, 'newer')]).next.habits.h.name).toBe('newer')
  expect(a.habits.h.name).toBe('new')
})

it('works out when reminders are due', () => {
  const s = blank()
  const task = (id: string, x: object) => { s.tasks[id] = { ...TASK_DEFAULTS, id, title: id, createdAt: 1, updatedAt: 1, ...x } }
  task('timed', { day: '2026-12-26', time: '10:00', remind: 30 })
  task('both', { day: '2026-12-26', due: '2026-12-27' })
  task('finished', { due: '2026-12-27', doneOn: NOW })
  const list = remindersFrom(s, new Date(2026, 11, 25, 12).getTime(), NOW)
  expect(list.map((r) => [r.taskId, r.at])).toEqual([['timed', new Date(2026, 11, 26, 9, 30).getTime()], ['both', new Date(2026, 11, 27, 9).getTime()]])
})

describe('moving between devices', () => {
  const data = Uint8Array.from({ length: 20_011 }, (_, i) => (i * i * 31 + (i >> 3)) & 255)
  it('survives the text form', () => {
    for (const n of [1, 2, 3, 500]) expect(fromText(toText(data.slice(0, n)))).toEqual(data.slice(0, n))
    expect(fromText('https://x')).toBeNull()
  })
  it.each([0, 0.3, 0.7])('arrives whole when %d of the codes are missed', (miss) => {
    const b = beam(data, 480)
    const c = new Catcher()
    let x = 7
    let read = 0
    for (let n = 3; !c.result && n < 2000; n++) { x = (x * 48271) % 2147483647; if (x / 2147483647 >= miss) { c.add(b.code(n)); read++ } }
    expect(c.result).toEqual(data)
    expect(read).toBeLessThan(b.count * 1.3 + 6)
  })
  it('starts over for a different set, and ignores other codes', () => {
    const c = new Catcher()
    c.add(beam(data, 480).code(0))
    expect(c.add('HELLO')).toBe('foreign')
    const small = Uint8Array.from([1, 2, 3])
    c.add(beam(small, 480).code(0))
    expect(c.result).toEqual(small)
  })
  it('packs and unpacks', async () => expect(await unpack(await pack('héllo 🌷'))).toBe('héllo 🌷'))
})

describe('color schemes', () => {
  const v = (c: object) => schemeVars({ ...DEFAULT_SCHEME, ...c })
  it.each([...SCHEMES.map((s) => [s.name, s.colors] as const), ['grey on grey', { bg: '#777777', card: '#808080', ink: '#7a7a7a', accent: '#808080', warm: '#7f7f7f' }] as const, ['clashing', { bg: '#ffffff', card: '#101010', ink: '#222222', accent: '#0000ff', warm: '#ff0000' }] as const])('%s stays readable', (_, c) => {
    const x = v(c)
    const least = c.card === '#808080' ? 3.5 : 4.5
    for (const t of ['--page-ink', '--page-soft', '--warm', '--good', '--bad', '--link']) for (const on of ['--bg', '--card']) expect(contrast(x[t], x[on]), `${t} on ${on}`).toBeGreaterThanOrEqual(least)
    expect(contrast(x['--on-accent'], x['--accent'])).toBeGreaterThanOrEqual(least)
  })
  it('leaves the standard schemes as designed', () => { for (const s of SCHEMES) expect([s.id, wasAdjusted(s.colors)]).toEqual([s.id, false]) })
})

describe('tiles that follow the day', () => {
  const s = (p: object = {}) => ({ order: [], rank: {}, follow: true, ...p }) as unknown as Settings
  it('splits the day, with the small hours belonging to the night', () => {
    expect([0, 299, 300, 719, 720, 1019, 1020, 1319, 1320].map(partAt)).toEqual([3, 3, 0, 0, 1, 1, 2, 2, 3])
  })
  it('puts sleep first in the morning, then habits, water and tasks', () => {
    expect(orderIn(s(), 0)[0]).toBe('sleep')
    expect(orderIn(s(), 1).slice(0, 3).sort()).toEqual(['habits', 'tasks', 'water'])
    expect(orderIn(s({ follow: false }), 0)).toEqual(TILE_IDS)
  })
  it('keeps a tile exactly where it is dropped, in that part of the day only', () => {
    for (const part of [0, 1, 2, 3]) for (const id of TILE_IDS) for (const to of TILE_IDS) {
      const was = s({ order: ['money', 'sleep', 'goals'] })
      const want = moved(orderIn(was, part), id, to)
      if (want === orderIn(was, part)) continue
      const now = { ...was, ...placed(was, part, want, id) } as Settings
      expect(orderIn(now, part)).toEqual(want)
      for (const p of [0, 1, 2, 3]) if (p !== part) expect(TILE_IDS.map((x) => rankOf(now, x, p))).toEqual(TILE_IDS.map((x) => rankOf(was, x, p)))
    }
  })
})

describe('arranging tiles', () => {
  it('moves one tile and keeps the rest in order', () => {
    const o = arranged([])
    expect(o).toEqual(TILE_IDS)
    expect(moved(o, 'money', 'habits').slice(0, 3)).toEqual(['money', 'habits', 'water'])
    expect(moved(o, 'habits', 'mood').slice(0, 3)).toEqual(['water', 'mood', 'habits'])
  })
  it('finds a place for tiles an older order does not know', () => {
    const o = arranged(['money', 'habits', 'gone', 'habits'])
    expect(o).toHaveLength(TILE_IDS.length)
    expect(o.slice(0, 3)).toEqual(['money', 'habits', 'water'])
  })
})

describe('hours of the calendar', () => {
  const lay = (...x: [number, number][]) => layout(x.map(([from, to], item) => ({ item, from, to }))).sort((a, b) => a.item - b.item).map((b) => [b.lane, b.lanes])
  it('puts overlapping tasks side by side, and only those', () => {
    expect(lay([540, 600], [600, 660])).toEqual([[0, 1], [0, 1]])
    expect(lay([540, 660], [600, 720], [660, 700], [800, 830])).toEqual([[0, 2], [1, 2], [0, 2], [0, 1]])
  })
  it('keeps short and late tasks tall enough to read', () => {
    expect(layout([{ item: 0, from: 600, to: 605 }])[0]).toMatchObject({ from: 600, to: 630 })
    expect(layout([{ item: 0, from: 1435, to: 1440 }])[0]).toMatchObject({ from: 1410, to: 1440 })
  })
  it('carries a task past midnight onto the next day', () => {
    expect(part({ time: '21:00', minutes: 300 })).toEqual({ from: 1260, to: 1440 })
    expect(part({ time: '21:00', minutes: 300 }, true)).toEqual({ from: 0, to: 120 })
    expect(part({ time: '21:00', minutes: 60 }, true)).toBe(null)
  })
})

describe('home screen widgets', () => {
  const water = habit({ id: 'w', kind: 'count', target: 8, unit: 'glasses', widget: 'water' })
  const tap = (n: number, t: object) => ({ n, at: Date.now(), day: NOW, ...t }) as WidgetTap
  const start = (h: Habit[] = [], tasks: Task[] = []) => applyChanges([...h.map((rec) => ({ table: 'habits' as const, rec })), ...tasks.map((rec) => ({ table: 'tasks' as const, rec }))])
  const task = (p: Partial<Task>): Task => ({ ...TASK_DEFAULTS, id: 't', title: 'T', createdAt: 1, updatedAt: 1, ...p })

  it('covers the coming week, each day with its own habits and tasks', () => {
    const s = withLogs(water, [NOW], 3)
    s.habits.g = habit({ id: 'g', order: 1, days: [6] })
    s.tasks = { a: task({ id: 'a', day: NOW }), b: task({ id: 'b', day: addDays(NOW, 2) }), c: task({ id: 'c', day: NOW, doneOn: NOW }) }
    const d = widgetData(s, NOW)
    expect(Object.keys(d.days)).toHaveLength(7)
    expect(d.days[NOW].habits).toEqual(['w'])
    expect(d.days[addDays(NOW, 1)].habits).toEqual(['w', 'g'])
    expect(d.days[NOW].tasks.map((t) => [t.id, t.done])).toEqual([['a', false], ['c', true]])
    expect(d.days[addDays(NOW, 2)].tasks.map((t) => t.id)).toEqual(['a', 'b'])
    expect(d.habits.w.values).toEqual({ [NOW]: 3 })
    expect(d.linked.water).toBe('w')
  })
  it('brings taps in, on the day they were made', () => {
    start([water], [task({ day: NOW })])
    applyTap(tap(1, { type: 'add', id: 'w', value: 1 }))
    applyTap(tap(2, { type: 'add', id: 'w', value: 1 }))
    applyTap(tap(3, { type: 'mood', value: 4 }))
    applyTap(tap(4, { type: 'task', id: 't', done: true }))
    applyTap(tap(5, { type: 'set', id: 'gone', value: 1 }))
    const s = getState()
    expect(s.logs[`w:${NOW}`].value).toBe(2)
    expect((s.entries[NOW] as { mood: number }).mood).toBe(4)
    expect(s.tasks.t.doneOn).toBe(NOW)
    applyTap(tap(6, { type: 'task', id: 't', done: false }))
    expect(getState().tasks.t.doneOn).toBeNull()
  })
  it('dates a change to the tap, so that something newer from elsewhere wins', () => {
    start([{ ...water, id: 'w2' }])
    applyTap(tap(1, { type: 'add', id: 'w2', value: 1, at: 5000 }))
    expect(getState().logs[`w2:${NOW}`].updatedAt).toBe(5000)
    applyTap(tap(2, { type: 'add', id: 'w2', value: 1, at: 4000 }))
    expect(getState().logs[`w2:${NOW}`]).toMatchObject({ value: 2, updatedAt: 5001 })
  })
  it('knows when a weekly habit was done on another day', () => {
    const d = widgetData(withLogs(habit({ freq: 'weekly' }), ['2026-12-24']), NOW)
    expect(d.habits.h.values[NOW]).toBe(1)
    expect(d.habits.h.locked).toEqual([NOW, '2026-12-26', '2026-12-27'].filter((x) => x < addDays(startOfWeek(NOW, 1), 7)))
  })
})
