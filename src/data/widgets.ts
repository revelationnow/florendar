import { DEFAULT_SCHEME, schemeVars } from '../ui/theme'
import { quietly } from '../ui/ui'
import { setValue, stepOf } from './actions'
import { COLORS } from './areas'
import { addDays, fmtTime, relDay, startOfWeek, type Day } from './dates'
import { activeHabits, goalProgress, habitsOn, isDone, valueFor, valueOn } from './stats'
import { asOf, getState, live, put, settingsOf } from './store'
import { byUrgency, completeTask, isForToday, isLate, reopenTask } from './tasks'
import type { Goal, Habit, State, Task, Vision, WidgetId } from './types'

/**
 * What the Android home screen widgets show. They can't read the app's storage, so the app hands them this
 * copy whenever something changes. It covers a week, so they stay right for days when the app isn't opened.
 */
export const WIDGET_DAYS = 7
export interface WidgetHabit { name: string; art: string; tile: string; petal: string; kind: Habit['kind']; target: number; step: number; unit: string; weekly: boolean; values: Record<Day, number>; /** Done on another day of the week, so a tap changes nothing. */ locked: Day[] }
export interface WidgetTask { id: string; title: string; meta: string; late: boolean; priority: number; done: boolean }
export interface WidgetData {
  version: 1
  ready: boolean
  colors: { card: string; ink: string; soft: string; accent: string; onAccent: string; warm: string }
  days: Record<Day, { habits: string[]; tasks: WidgetTask[]; week: Day }>
  habits: Record<string, WidgetHabit>
  linked: Partial<Record<WidgetId, string>>
  moods: Record<Day, number>
  goals: { title: string; share: number; label: string }[]
  visions: { key: string; caption: string }[]
}

/** Which picture a habit's flower is; the pictures themselves are sent once. */
export const artOf = (h: Pick<Habit, 'flower' | 'color'>) => `${h.flower}-${h.color}`
/** Changes with the picture, so that a new one is sent. */
export const visionKey = (v: Vision) => (v.image ? `${v.id}-${v.updatedAt}` : `art-${v.art ?? 'sunset'}`).replace(/[^\w-]/g, '')
export const pinned = (s: State) => live(s, 'visions').sort((a, b) => a.order - b.order).slice(0, 12)

const metaOf = (t: Task, day: Day) => {
  const rel = (d: Day) => relDay(d, day).replace(/^(Y|To)/, (x) => x.toLowerCase())
  const text = [
    t.day === day && t.time ? fmtTime(t.time) : '',
    !t.doneOn && t.day && t.day < day ? `since ${rel(t.day)}` : '',
    t.due && !t.doneOn ? `${t.due < day ? 'was due' : 'due'} ${rel(t.due)}` : '',
  ].filter(Boolean).join(', ')
  return text && text[0].toUpperCase() + text.slice(1)
}

export function widgetData(s: State, now: Day): WidgetData {
  const days = Array.from({ length: WIDGET_DAYS }, (_, i) => addDays(now, i))
  const habits = activeHabits(s)
  const tasks = live(s, 'tasks')
  const brief = (t: Task, d: Day): WidgetTask => ({ id: t.id, title: t.title, meta: metaOf(t, d), late: isLate(t, d), priority: t.priority, done: !!t.doneOn })
  const goal = (g: Goal) => { const { value, target } = goalProgress(s, g); return { g, value, target, share: target ? Math.min(1, value / target) : 0 } }
  const { onboarded, scheme, weekStart } = settingsOf(s)
  const look = schemeVars(scheme ?? DEFAULT_SCHEME)
  return {
    version: 1,
    ready: onboarded,
    colors: { card: look['--card'], ink: look['--page-ink'], soft: look['--page-soft'], accent: look['--accent'], onAccent: look['--on-accent'], warm: look['--warm'] },
    days: Object.fromEntries(days.map((d) => [d, {
      habits: habitsOn(s, d).map((h) => h.id),
      tasks: [...tasks.filter((t) => isForToday(t, d)).sort(byUrgency), ...(d === now ? tasks.filter((t) => t.doneOn === now) : [])].slice(0, 24).map((t) => brief(t, d)),
      week: startOfWeek(d, weekStart),
    }])),
    habits: Object.fromEntries(habits.map((h) => [h.id, {
      name: h.name, art: artOf(h), ...COLORS[h.color], kind: h.kind, target: h.target, step: stepOf(h), unit: h.unit, weekly: h.freq === 'weekly',
      values: Object.fromEntries(days.map((d) => [d, valueFor(s, h, d)]).filter(([, v]) => v)),
      locked: days.filter((d) => h.freq === 'weekly' && isDone(s, h, d) && valueOn(s, h, d) < h.target),
    }])),
    linked: Object.fromEntries(habits.filter((h) => h.widget).reverse().map((h) => [h.widget!, h.id])),
    moods: Object.fromEntries(days.map((d) => [d, s.entries[d]]).filter(([, e]) => typeof e === 'object' && !e.deleted && e.mood != null).map(([d, e]) => [d, (e as { mood: number }).mood])),
    goals: live(s, 'goals').filter((g) => g.year === +now.slice(0, 4)).map(goal).sort((a, b) => Number(a.share >= 1) - Number(b.share >= 1) || a.g.createdAt - b.g.createdAt).slice(0, 12)
      .map(({ g, value, target, share }) => ({ title: g.title, share, label: `${value.toLocaleString()} of ${target.toLocaleString()}` })),
    visions: pinned(s).map((v) => ({ key: visionKey(v), caption: v.caption })),
  }
}

/** A tap on a widget. `n` counts up, `at` is when it happened and `day` the day it was for. */
export type WidgetTap = { n: number; at: number; day: Day } & (
  | { type: 'add'; id: string; value: number }
  | { type: 'set'; id: string; value: number }
  | { type: 'task'; id: string; done: boolean }
  | { type: 'mood'; value: number | null })

/** Brings a tap into the planner. Things deleted since are left alone. */
export function applyTap(a: WidgetTap) {
  asOf(a.at, () => quietly(() => {
    const s = getState()
    if (a.type === 'mood') {
      const e = s.entries[a.day]
      put('entries', e ? { id: a.day, mood: a.value, ...(e.deleted ? { energy: null, good: ['', '', ''], text: '', deleted: false } : {}) } : { id: a.day, mood: a.value, energy: null, good: ['', '', ''], text: '' })
    } else if (a.type === 'task') {
      const t = s.tasks[a.id]
      if (!t || t.deleted || !!t.doneOn === a.done) return
      if (a.done) completeTask(t, a.day); else reopenTask(t)
    } else {
      const h = s.habits[a.id]
      if (h && !h.deleted) setValue(h, a.day, a.type === 'set' ? a.value : valueOn(s, h, a.day) + a.value)
    }
  }))
}
