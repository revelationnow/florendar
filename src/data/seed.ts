import { addDays, startOfWeek, today, fromDay } from './dates'
import { record, putMany, settingsOf, getState } from './store'
import { TASK_DEFAULTS } from './defaults'
import type { Bucket, Change, Habit, Repeat, Task } from './types'

type Starter = Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'order'>
const h = (
  name: string, icon: string, color: Habit['color'], flower: Habit['flower'], area: Habit['area'],
  more: Partial<Starter> = {},
): Starter => ({ name, icon, color, flower, area, kind: 'check', target: 1, unit: '', freq: 'daily', days: [], ...more })

export const STARTERS: Starter[] = [
  h('Drink water', 'droplets', 'blue', 'bluebell', 'health', { kind: 'count', target: 8, unit: 'glasses', widget: 'water' }),
  h('Gym / workout', 'dumbbell', 'coral', 'daisy', 'health', { kind: 'minutes', target: 45, unit: 'min' }),
  h('Sleep', 'moon', 'indigo', 'pansy', 'health', { kind: 'count', target: 8, unit: 'hours', widget: 'sleep' }),
  h('Meditation', 'leaf', 'sage', 'lupine', 'mind', { kind: 'minutes', target: 10, unit: 'min', widget: 'breathe' }),
  h('Read', 'book', 'amber', 'poppy', 'growth', { kind: 'count', target: 20, unit: 'pages' }),
  h('Deep work', 'laptop', 'navy', 'bluebell', 'work', { kind: 'minutes', target: 120, unit: 'min' }),
  h('Skincare AM', 'sun', 'sand', 'tulip', 'health'),
  h('Skincare PM', 'sparkles', 'mauve', 'cosmos', 'health'),
  h('No-spend day', 'piggy', 'green', 'daisy', 'money'),
  h('Call family', 'phone', 'rose', 'foxglove', 'people', { freq: 'weekly' }),
  h('Steps', 'footprints', 'amber', 'poppy', 'health', { kind: 'count', target: 8000, unit: 'steps' }),
  h('Journaling', 'pen', 'coral', 'tulip', 'mind'),
  h('Learn a language', 'languages', 'teal', 'lupine', 'growth', { kind: 'minutes', target: 15, unit: 'min' }),
  h('Clean 10 minutes', 'sparkles', 'olive', 'cosmos', 'home'),
]
export const STARTER_DEFAULTS = [0, 1, 2, 3, 4, 7]

export function plantStarters(picked: number[]) {
  putMany(picked.map((i, order) => record('habits', { ...STARTERS[i], order })))
}

/** A lived-in planner to look around in. Clearly marked in the app and wiped by "Start my own". */
export function loadSample(name: string) {
  const now = today()
  const year = +now.slice(0, 4)
  let seed = 7
  let goalHabit = ''
  let deepWork = ''
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const out: Change[] = []
  const born = fromDay(addDays(now, -170)).getTime()
  const back = (c: Change) => { c.rec.createdAt = born; out.push(c) }

  const odds = [0.93, 0.62, 0.8, 0.88, 0.74, 0.7, 0.97, 0.86, 0.5, 0.3, 0.55, 0.72, 0.6, 0.66]
  const doneToday = [5 / 8, 0, 1, 1, 0.4, 0.375, 1, 0, 0, 0, 0.62, 0, 0, 0]
  STARTERS.forEach((s, order) => {
    const c = record('habits', { ...s, order })
    back(c)
    for (let i = 170; i >= 0; i--) {
      const day = addDays(now, -i)
      const ok = i > 0 && (i < 6 + order * 2 || rnd() < odds[order])
      const share = i === 0 ? doneToday[order] : ok ? 1 : s.kind === 'check' ? 0 : Math.round(rnd() * 6) / 10
      const value = s.unit === 'hours' && !ok && i > 0 ? 6 + Math.round(rnd() * 3) / 2 : Math.round(s.target * share)
      if (value) out.push(record('logs', { id: `${c.rec.id}:${day}`, habitId: c.rec.id, day, value }))
    }
    if (order === 3) goalHabit = c.rec.id
    if (order === 5) deepWork = c.rec.id
  })

  const goalIds: string[] = []
  const goal = (g: object) => { const c = record('goals', {
    year, area: 'health', icon: 'target', metric: 'number', target: 1, current: 0, unit: '', milestones: [], habitId: null, achievedOn: null, title: '', ...g,
  }); goalIds.push(c.rec.id); out.push(c) }
  const ms = (names: string[], n: number) => names.map((title, i) => ({ id: `m${i}`, title, done: i < n }))
  const goals = [
    { title: 'Run a half marathon', icon: 'footprints', metric: 'milestones', milestones: ms(['Run 5 km', 'Run 10 km', 'Run 15 km', 'Sign up', 'Race day'], 3) },
    { title: 'Meditate 200 times', area: 'mind', icon: 'leaf', metric: 'habit', target: 200, unit: 'sessions', habitId: goalHabit },
    { title: 'Launch my design newsletter', area: 'work', icon: 'rocket', metric: 'milestones', milestones: ms(['Pick a name', 'Write three issues', 'Set up the page', 'Invite friends', 'Send issue one'], 2) },
    { title: 'Save a safety net', area: 'money', icon: 'piggy', target: 6000, current: 3900, unit: '$' },
    { title: 'Read 24 books', area: 'growth', icon: 'book', metric: 'books', target: 24, unit: 'books' },
    { title: 'Hold a 20-minute conversation in Spanish', area: 'growth', icon: 'languages', target: 100, current: 41, unit: 'hours' },
  ]
  goals.forEach(goal)
  goals.slice(0, 4).forEach((g) => goal({ ...g, year: year + 1, current: 0, milestones: (g.milestones ?? []).map((m) => ({ ...m, done: false })) }))

  const bucket = (id: string, name: string, color: Bucket['color'], order: number) => { out.push(record('buckets', { id, name, color, order })); return id }
  const flat = bucket('sample-flat', 'Flat', 'teal', 1)
  const letter = bucket('sample-newsletter', 'Newsletter', 'indigo', 2)
  const trip = bucket('sample-lisbon', 'Lisbon', 'coral', 3)
  let n = 0
  const task = (title: string, p: Partial<Task> = {}, steps: string[] = [], done = 0) =>
    out.push(record('tasks', { ...TASK_DEFAULTS, title, order: ++n * 1000, steps: steps.map((t, i) => ({ id: `s${i}`, title: t, done: i < done })), ...p }))
  const every = (unit: Repeat['unit'], x: Partial<Repeat> = {}): Repeat => ({ every: 1, unit, days: [], dom: null, until: null, fromDone: false, ...x })
  task('Morning walk', { day: now, time: '07:30', area: 'health', doneOn: now, repeat: every('day'), series: 'sample-walk' })
  task('Design review', { day: now, time: '11:00', minutes: 60, area: 'work', doneOn: now, tags: ['design'] })
  task('Lunch with Priya', { day: now, time: '13:00', minutes: 60, area: 'people' })
  task('Pick up parcel', { day: now, time: '17:30', minutes: 15, area: 'home', tags: ['errand'] })
  task('Reply to landlord', { day: addDays(now, -1), due: now, area: 'home', bucketId: flat, priority: 3 })
  task('Write issue three', { day: now, due: addDays(now, 3), area: 'work', bucketId: letter, priority: 2, status: 'doing', goalId: goalIds[2], habitId: deepWork, minutes: 60, tags: ['writing'] }, ['Pick a theme', 'First draft', 'Find two images', 'Proofread'], 2)
  task('Send draft to Tom', { day: addDays(now, 1), time: '16:00', area: 'work', bucketId: letter, goalId: goalIds[2], tags: ['writing'] })
  task('Dentist', { day: addDays(now, 2), time: '09:15', minutes: 45, area: 'health', remind: 60 })
  task('Water the plants', { day: addDays(now, 1), area: 'home', bucketId: flat, repeat: every('week', { days: [2, 6] }) })
  task('Pay rent', { day: null, due: `${addDays(`${now.slice(0, 7)}-28`, 5).slice(0, 7)}-01`, area: 'money', bucketId: flat, priority: 3, repeat: every('month', { dom: 1 }), tags: ['bills'] })
  task('Book train tickets', { bucketId: trip, tags: ['travel'] })
  task('Pack for Lisbon', { due: addDays(now, 46), bucketId: trip, priority: 1, tags: ['travel'] }, ['Passport', 'Charger', 'Rain jacket'])
  task('Fix the bathroom shelf', { bucketId: flat, priority: 1, area: 'home' })

  const books: [string, string, 'finished' | 'reading' | 'want', string][] = [
    ['Piranesi', 'Susanna Clarke', 'finished', '#7b2f4b'], ['The Midnight Library', 'Matt Haig', 'finished', '#2f4f8a'],
    ['Atomic Habits', 'James Clear', 'finished', '#ece3d2'], ['Circe', 'Madeline Miller', 'finished', '#d09a3c'],
    ['Deep Work', 'Cal Newport', 'finished', '#2b2f3a'], ['Normal People', 'Sally Rooney', 'finished', '#8fc3ae'],
    ['The Overstory', 'Richard Powers', 'finished', '#2f5a3f'], ['Educated', 'Tara Westover', 'finished', '#b04532'],
    ['Quiet', 'Susan Cain', 'finished', '#9a86cf'], ['Pachinko', 'Min Jin Lee', 'finished', '#a92f4e'],
    ['Wintering', 'Katherine May', 'reading', '#7ea4c9'], ['The Song of Achilles', 'Madeline Miller', 'want', '#1f6d6a'],
  ]
  books.forEach(([title, author, status, color], i) => out.push(record('books', {
    title, author, status, color, pages: 320, page: status === 'finished' ? 320 : status === 'reading' ? 140 : 0,
    rating: status === 'finished' ? 4 + (i % 2) : 0, finishedOn: status === 'finished' ? addDays(now, -12 - i * 16) : null,
  })))

  const good = ['Called mom back', 'Sun on the balcony', 'Finished the draft', 'A long walk', 'Good coffee', 'Slept early']
  for (let i = 1; i < 34; i++) if (rnd() < 0.85) out.push(record('entries', {
    id: addDays(now, -i), mood: 2 + Math.round(rnd() * 2), energy: 40 + Math.round(rnd() * 50),
    good: [good[i % 6], i % 2 ? good[(i + 2) % 6] : '', ''], text: i % 4 === 1 ? 'A slower day than planned, and better for it.' : '',
  }))

  const spend: [string, string, number][] = [
    ['Groceries', 'Weekly shop', 64.2], ['Eating out', 'Ramen', 18.5], ['Transport', 'Train', 12], ['Fun', 'Cinema', 15],
    ['Bills', 'Electricity', 58], ['Groceries', 'Market', 23.8], ['Shopping', 'Running socks', 16], ['Eating out', 'Coffee', 4.5],
  ]
  for (let i = 0; i < 40; i++) {
    const [category, note, amount] = spend[i % spend.length]
    out.push(record('txns', { day: addDays(now, -Math.floor(i * 1.4)), amount, kind: 'expense', category, note }))
  }
  for (const m of [now.slice(0, 7), addDays(`${now.slice(0, 7)}-01`, -1).slice(0, 7)])
    out.push(record('txns', { day: `${m}-01`, amount: 3200, kind: 'income', category: 'Salary', note: 'Pay' }))
  for (const [id, limit] of [['Groceries', 320], ['Eating out', 120], ['Fun', 80], ['Transport', 90]] as const)
    out.push(record('budgets', { id, limit }))

  ;['sunset', 'mountains', 'town', 'forest'].forEach((art, order) => out.push(record('visions', {
    caption: ['Slow evenings', 'Hike the ridge', 'Lisbon in spring', 'More green'][order], art, image: null, order,
  })))
  out.push(record('notes', { title: 'Packing list', body: 'Passport\nRain jacket\nBook for the train', color: 'teal', pinned: true }))
  out.push(record('notes', { title: 'Gift ideas', body: 'Ceramic mug for Dad\nPlant for Priya', color: 'mauve', pinned: false }))
  out.push(record('countdowns', { title: 'Lisbon trip', day: addDays(now, 47), color: 'coral' }))
  out.push(record('resets', {
    id: startOfWeek(addDays(now, -7), 1), checks: ['tidy', 'plan', 'meals'], well: 'Kept mornings phone-free.',
    release: 'The half-finished shelf.', intention: 'One thing at a time.', doneOn: addDays(startOfWeek(now, 1), -1),
  }))
  out.push(record('settings', { ...settingsOf(getState()), id: 'main', name, onboarded: true, sample: true, booksPerYear: 24 }))
  putMany(out)
}
