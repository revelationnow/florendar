import { addDays, daysBetween, fromDay, startOfWeek, toDay, weekday, type Day } from './dates'
import type { Repeat, Task } from './types'

const monthDay = (y: number, m: number, d: number): Day => toDay(new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate())))

/** The first repeat after `base`. */
function step(r: Repeat, base: Day): Day {
  const n = Math.max(1, Math.round(r.every))
  if (r.unit === 'day') return addDays(base, n)
  if (r.unit === 'week') {
    if (!r.days.length) return addDays(base, 7 * n)
    // Remaining picked days of this week, then the first one n weeks on.
    const week = startOfWeek(base, 1)
    for (let i = 1; i < 7; i++) {
      const d = addDays(base, i)
      if (startOfWeek(d, 1) !== week) break
      if (r.days.includes(weekday(d))) return d
    }
    let d = addDays(week, 7 * n)
    while (!r.days.includes(weekday(d))) d = addDays(d, 1)
    return d
  }
  const b = fromDay(base)
  const dom = r.dom ?? b.getDate()
  return r.unit === 'month' ? monthDay(b.getFullYear(), b.getMonth() + n, dom) : monthDay(b.getFullYear() + n, b.getMonth(), dom)
}

/** Next day after finishing on `now`; missed repeats in between are skipped. null when it has ended. */
export function nextDay(r: Repeat, base: Day, now: Day): Day | null {
  let d = step(r, r.fromDone ? now : base)
  for (let i = 0; d <= now && i < 5000; i++) d = step(r, d)
  return r.until && d > r.until ? null : d
}

/** First day on or after `from` that fits a new repeat. */
export function firstDay(r: Repeat, from: Day): Day {
  if (r.unit === 'week' && r.days.length) {
    let d = from
    while (!r.days.includes(weekday(d))) d = addDays(d, 1)
    return d
  }
  if (r.unit === 'month' && r.dom) {
    const b = fromDay(from)
    const d = monthDay(b.getFullYear(), b.getMonth(), r.dom)
    return d >= from ? d : monthDay(b.getFullYear(), b.getMonth() + 1, r.dom)
  }
  return from
}

/** Days a still-open repeating task will come back on, up to `to`. For showing ahead in the calendar. */
export function upcoming(t: Task, to: Day): Day[] {
  const base = t.day ?? t.due
  if (!t.repeat || t.repeat.fromDone || t.doneOn || !base) return []
  const out: Day[] = []
  for (let d = step(t.repeat, base); d <= to && out.length < 400; d = step(t.repeat, d)) {
    if (t.repeat.until && d > t.repeat.until) break
    out.push(d)
  }
  return out
}

/** The task as it will be next time, or null when the repeat has ended. */
export function nextTask(t: Task, now: Day): (Partial<Task> & { id: string }) | null {
  const base = t.day ?? t.due ?? now
  if (!t.repeat) return null
  const day = nextDay(t.repeat, base, now)
  if (!day) return null
  const shift = daysBetween(base, day)
  const series = t.series ?? t.id
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = t
  return {
    ...rest, id: `${series}:${day}`, series, day: t.day || !t.due ? day : null, due: t.due && addDays(t.due, shift),
    steps: t.steps.map((x) => ({ ...x, done: false })), doneOn: null, status: 'todo', credit: 0, deleted: false,
  }
}

const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function repeatText(r: Repeat): string {
  const n = r.every
  const set = [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  const on = set.join() === '1,2,3,4,5' ? 'weekday' : set.map((d) => NAMES[d]).join(', ')
  const what = r.unit === 'week' && set.length ? (n === 1 ? `Every ${on}` : `Every ${n} weeks on ${on}`) : n === 1 ? `Every ${r.unit}` : `Every ${n} ${r.unit}s`
  return what + (r.fromDone ? ' after done' : '')
}
