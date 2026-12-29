import { AREAS, type Ring } from './areas'
import { addDays, daysBetween, startOfWeek, toDay, weekday, type Day } from './dates'
import { live, settingsOf } from './store'
import type { Goal, Habit, State, Task } from './types'

/** Everything here is worked out from the records, never stored, so it can't disagree after a merge. */

export const valueOn = (s: State, h: Habit, day: Day) => {
  const l = s.logs[`${h.id}:${day}`]
  return l && !l.deleted ? l.value : 0
}

/** Value that counts for `day`: the day's own, or the best of its week for a weekly habit. */
export function valueFor(s: State, h: Habit, day: Day) {
  if (h.freq === 'daily') return valueOn(s, h, day)
  const first = startOfWeek(day, settingsOf(s).weekStart)
  let best = 0
  for (let i = 0; i < 7; i++) best = Math.max(best, valueOn(s, h, addDays(first, i)))
  return best
}

export const isDone = (s: State, h: Habit, day: Day) => valueFor(s, h, day) >= h.target
export const isPlanned = (h: Habit, day: Day) => h.freq === 'weekly' || !h.days.length || h.days.includes(weekday(day))

export const activeHabits = (s: State) =>
  live(s, 'habits').filter((h) => !h.archived).sort((a, b) => a.order - b.order)

export const habitsOn = (s: State, day: Day) => activeHabits(s).filter((h) => isPlanned(h, day) || isDone(s, h, day))

/** Days (or weeks) in a row. Today still open doesn't break it. */
export function streak(s: State, h: Habit, now: Day): number {
  let n = 0
  if (h.freq === 'weekly') {
    let d = now
    if (!isDone(s, h, d)) d = addDays(d, -7)
    while (isDone(s, h, d)) { n++; d = addDays(d, -7) }
    return n
  }
  let d = now
  if (!isDone(s, h, d)) d = addDays(d, -1)
  for (let i = 0; i < 5000; i++, d = addDays(d, -1)) {
    if (isDone(s, h, d)) n++
    else if (isPlanned(h, d)) break
  }
  return n
}

/** Share of the day's habits done, 0 to 1, or null when nothing was planned yet. */
export function dayScore(s: State, day: Day): number | null {
  let planned = 0
  let done = 0
  for (const h of activeHabits(s)) {
    const ok = valueOn(s, h, day) >= h.target
    if (h.freq === 'weekly' ? !ok : !ok && !(isPlanned(h, day) && toDay(new Date(h.createdAt)) <= day)) continue
    planned++
    if (ok) done++
  }
  return planned ? done / planned : null
}

export const entryHasContent = (e: { mood: number | null; energy: number | null; good: string[]; text: string }) =>
  e.mood != null || e.energy != null || !!e.text.trim() || e.good.some((g) => g.trim())

export const taskXp = (t: Task) => (t.priority === 3 ? 10 : 5)
export const habitXp = (h: Habit) => (h.kind === 'check' ? 10 : 20)

/** XP earned per day. Deleted habits still count: the work was done. */
export function xpByDay(s: State): Map<Day, number> {
  const m = new Map<Day, number>()
  const add = (d: Day | null, n: number) => { if (d) m.set(d, (m.get(d) ?? 0) + n) }
  const weeks = new Set<string>()
  const ws = settingsOf(s).weekStart
  for (const l of live(s, 'logs').sort((a, b) => (a.day < b.day ? -1 : 1))) {
    const h = s.habits[l.habitId]
    if (!h || l.value < h.target) continue
    if (h.freq === 'weekly') {
      const k = `${h.id}:${startOfWeek(l.day, ws)}`
      if (weeks.has(k)) continue
      weeks.add(k)
    }
    add(l.day, habitXp(h))
  }
  for (const e of live(s, 'entries')) if (entryHasContent(e)) add(e.id, 20)
  for (const t of live(s, 'tasks')) add(t.doneOn, taskXp(t))
  for (const g of live(s, 'goals')) add(g.achievedOn, 100)
  for (const b of live(s, 'books')) if (b.status === 'finished') add(b.finishedOn, 50)
  for (const r of live(s, 'resets')) add(r.doneOn, 30)
  return m
}

const LEVELS = ['Seed', 'Sprout', 'Seedling', 'Sapling', 'Young tree', 'Grove', 'Copse', 'Woodland', 'Greenwood', 'Deepwood', 'Wildwood', 'Old growth', 'Ancient forest']
export const levelName = (level: number) => LEVELS[level - 1] ?? `level ${level}`
export const levelSize = (level: number) => 80 * (level + 1)

export function levelFor(total: number) {
  let level = 1
  let left = total
  while (left >= levelSize(level)) left -= levelSize(level++)
  return { level, into: left, size: levelSize(level) }
}

/** Days in a row with anything done. Every 7 days earns a freeze (2 at most) that covers a missed day. */
export function overallStreak(xp: Map<Day, number>, now: Day) {
  const days = [...xp].filter(([d, n]) => n > 0 && d <= now).map(([d]) => d).sort()
  if (!days.length) return { days: 0, freezes: 0 }
  let n = 0
  let freezes = 0
  let run = 0
  for (let d = days[0]; d <= now; d = addDays(d, 1)) {
    if (xp.get(d)) {
      n++
      if (++run % 7 === 0) freezes = Math.min(2, freezes + 1)
    } else if (d !== now) {
      if (freezes && n) freezes--
      else { n = 0; freezes = 0; run = 0 }
    }
  }
  return { days: n, freezes }
}

export function lifeBalance(s: State, now: Day): Record<Ring, number | null> {
  const out = {} as Record<Ring, number | null>
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, -i))
  for (const ring of ['Body', 'Mind', 'Life'] as Ring[]) {
    const areas = AREAS.filter((a) => a.ring === ring).map((a) => a.id)
    let planned = 0
    let got = 0
    for (const h of activeHabits(s).filter((h) => areas.includes(h.area))) {
      if (h.freq === 'weekly') {
        planned++
        got += Math.min(1, valueFor(s, h, now) / h.target)
        continue
      }
      const born = toDay(new Date(h.createdAt))
      for (const d of days) {
        const v = valueOn(s, h, d)
        if (!v && (!isPlanned(h, d) || d < born)) continue
        planned++
        got += Math.min(1, v / h.target)
      }
    }
    out[ring] = planned ? got / planned : null
  }
  return out
}

export function goalProgress(s: State, g: Goal): { value: number; target: number } {
  if (g.metric === 'milestones') return { value: g.milestones.filter((m) => m.done).length, target: g.milestones.length }
  const y = String(g.year)
  if (g.metric === 'books')
    return { value: live(s, 'books').filter((b) => b.status === 'finished' && b.finishedOn?.startsWith(y)).length, target: g.target }
  if (g.metric === 'tasks') {
    const linked = live(s, 'tasks').filter((t) => t.goalId === g.id)
    return { value: linked.filter((t) => t.doneOn).length, target: linked.length }
  }
  if (g.metric === 'habit') {
    const h = g.habitId ? s.habits[g.habitId] : undefined
    const n = h ? live(s, 'logs').filter((l) => l.habitId === h.id && l.day.startsWith(y) && l.value >= h.target).length : 0
    return { value: n, target: g.target }
  }
  return { value: g.current, target: g.target }
}

export const dayOfYearShare = (now: Day) => {
  const y = now.slice(0, 4)
  return (daysBetween(`${y}-01-01`, now) + 1) / (daysBetween(`${y}-01-01`, `${y}-12-31`) + 1)
}

export interface Overview {
  xpToday: number
  level: ReturnType<typeof levelFor>
  streak: ReturnType<typeof overallStreak>
}
let last: { s: State; now: Day; v: Overview } | null = null
export function overview(s: State, now: Day): Overview {
  if (last?.s === s && last.now === now) return last.v
  const xp = xpByDay(s)
  let total = 0
  xp.forEach((n) => (total += n))
  const v = { xpToday: xp.get(now) ?? 0, level: levelFor(total), streak: overallStreak(xp, now) }
  last = { s, now, v }
  return v
}
