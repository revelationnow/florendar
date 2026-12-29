import { toast } from '../ui/ui'
import { COLOR_IDS } from './areas'
import { today, addDays, type Day } from './dates'
import { TASK_DEFAULTS } from './defaults'
import type { Draft } from './parse'
import { nextTask } from './repeat'
import { isDone, taskXp, valueOn } from './stats'
import { getState, live, newId, put, putMany, record, settingsOf } from './store'
import type { Bucket, Change, Habit, State, Task } from './types'

export const PRIORITIES = [
  { id: 0, name: 'None', color: '#8a8ca0' }, { id: 1, name: 'Low', color: '#8fc4f5' },
  { id: 2, name: 'Medium', color: '#ffc879' }, { id: 3, name: 'High', color: '#ff9d94' },
] as const

export const newTask = (p: Partial<Task>) => put('tasks', { ...TASK_DEFAULTS, order: Date.now(), ...p })

export const bucketsOf = (s: State): Bucket[] => live(s, 'buckets').sort((a, b) => a.order - b.order)
export function bucketNamed(name: string): string {
  const all = bucketsOf(getState())
  const old = all.find((b) => b.name.toLowerCase() === name.trim().toLowerCase())
  return old?.id ?? put('buckets', { name: name.trim(), color: COLOR_IDS[(all.length * 5 + 2) % COLOR_IDS.length], order: Date.now() })
}
export const tagsOf = (s: State): string[] => [...new Set(live(s, 'tasks').flatMap((t) => t.tags))].sort()

/** What plain language gave us, as fields of a task. Creates the bucket if it is new. */
export function fromDraft(d: Draft): Partial<Task> {
  return {
    title: d.title, day: d.day, time: d.time, minutes: d.minutes ?? 30, due: d.due, priority: d.priority, tags: d.tags, repeat: d.repeat, remind: d.remind,
    ...(d.bucket ? { bucketId: bucketNamed(d.bucket) } : {}), steps: d.steps.map((title) => ({ id: newId(), title, done: false })),
  }
}

/* ---------- which list a task belongs in ---------- */
export const isLate = (t: Task, now: Day) => !t.doneOn && ((!!t.due && t.due < now) || (!!t.day && t.day < now))
/** On today's plate: planned for today or earlier, due by today, started, or urgent with no day. */
export const isForToday = (t: Task, now: Day) =>
  !t.doneOn && ((!!t.day && t.day <= now) || (!!t.due && t.due <= now) || t.status === 'doing' || (t.priority === 3 && !t.day && !t.due))
export const dateOf = (t: Task): Day | null => (t.day && t.due ? (t.day < t.due ? t.day : t.due) : t.day ?? t.due)
export const byUrgency = (a: Task, b: Task) =>
  (dateOf(a) ?? '9').localeCompare(dateOf(b) ?? '9') || (a.time ?? '99').localeCompare(b.time ?? '99') || b.priority - a.priority || a.order - b.order

/* ---------- finishing ---------- */
const creditFor = (h: Habit, t: Task) => (h.kind === 'minutes' ? t.minutes || 1 : h.kind === 'count' ? 1 : h.target)

export function completeTask(t: Task) {
  const s = getState()
  const now = today()
  const out: Change[] = []
  const h = t.habitId ? s.habits[t.habitId] : undefined
  let credit = 0
  if (h && !h.deleted) {
    const was = valueOn(s, h, now)
    credit = h.kind === 'check' ? Math.max(0, h.target - was) : creditFor(h, t)
    if (credit) out.push(record('logs', { id: `${h.id}:${now}`, habitId: h.id, day: now, value: was + credit, deleted: false }))
  }
  const next = nextTask(t, now)
  out.push(record('tasks', { id: t.id, doneOn: now, status: 'todo', credit, series: t.repeat ? t.series ?? t.id : t.series }))
  if (next) out.push(record('tasks', next))
  putMany(out)
  const bits = [`Done. +${taskXp(t)} XP`]
  if (h && credit) bits.push(isDone(getState(), h, now) ? `${h.name} is in bloom` : `counted towards ${h.name}`)
  if (next) bits.push(`back ${next.day ?? next.due}`)
  toast(bits.length > 1 ? `${bits[0]}, ${bits.slice(1).join(', ').replace(/(\d{4}-\d\d-\d\d)/, (d) => nice(d))}` : bits[0], () => reopenTask(getState().tasks[t.id]))
}
const nice = (d: Day) => (d === addDays(today(), 1) ? 'tomorrow' : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))

/** Puts a finished task back, with the habit credit and the next repeat it caused taken away. */
export function reopenTask(t: Task) {
  if (!t.doneOn) return
  const s = getState()
  const out: Change[] = [record('tasks', { id: t.id, doneOn: null, credit: 0 })]
  const h = t.habitId ? s.habits[t.habitId] : undefined
  if (h && t.credit) out.push(record('logs', { id: `${h.id}:${t.doneOn}`, value: Math.max(0, valueOn(s, h, t.doneOn) - t.credit) }))
  const next = nextTask({ ...t, doneOn: null }, t.doneOn)
  const made = next && s.tasks[next.id]
  if (made && !made.deleted && !made.doneOn) out.push(record('tasks', { id: made.id, deleted: true }))
  putMany(out)
}
export const toggleTask = (t: Task) => (t.doneOn ? reopenTask(t) : completeTask(t))

/** Moves a repeating task to its next day without doing it. */
export function skipTask(t: Task) {
  const base = t.day ?? t.due ?? today()
  const next = nextTask({ ...t, repeat: t.repeat && { ...t.repeat, fromDone: false } }, base > today() ? base : addDays(today(), -1))
  if (!next) { put('tasks', { id: t.id, deleted: true }); return toast('That was the last one', () => put('tasks', { id: t.id, deleted: false })) }
  put('tasks', { id: t.id, day: next.day, due: next.due, steps: next.steps, status: 'todo' })
  toast(`Skipped to ${nice((next.day ?? next.due)!)}`, () => put('tasks', { id: t.id, day: t.day, due: t.due, steps: t.steps, status: t.status }))
}

export const toggleStep = (t: Task, id: string) => put('tasks', { id: t.id, steps: t.steps.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) })

export function removeBucket(b: Bucket) {
  const inside = live(getState(), 'tasks').filter((t) => t.bucketId === b.id).map((t) => t.id)
  putMany([record('buckets', { id: b.id, deleted: true }), ...inside.map((id) => record('tasks', { id, bucketId: null }))])
  toast(`${b.name} deleted. Its tasks are in the inbox`, () =>
    putMany([record('buckets', { id: b.id, deleted: false }), ...inside.map((id) => record('tasks', { id, bucketId: b.id }))]))
}

/* ---------- reminders to come ---------- */
export interface Reminder { key: string; at: number; title: string; body: string; taskId: string | null }
const at = (d: Day, t: string) => new Date(`${d}T${t}:00`).getTime()

export function remindersFrom(s: State, from: number, now: Day): Reminder[] {
  const f = settingsOf(s)
  const out: Reminder[] = []
  for (const t of live(s, 'tasks')) {
    if (t.doneOn) continue
    const when = t.day ?? t.due
    if (t.remind != null && when) {
      const start = at(when, t.time ?? f.remindTime)
      out.push({ key: `${t.id}/task`, at: start - t.remind * 60_000, title: t.title, body: t.time ? `Starts at ${new Date(start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : t.day ? 'Planned for today' : 'Due today', taskId: t.id })
    }
    if (f.remindDeadlines && t.due && !(t.remind != null && !t.day)) out.push({ key: `${t.id}/due`, at: at(t.due, f.remindTime), title: t.title, body: 'Due today', taskId: t.id })
  }
  if (f.habitNudge)
    for (let i = 0; i < 7; i++) {
      const d = addDays(now, i)
      const open = i ? 1 : live(s, 'habits').filter((h) => !h.archived && h.freq === 'daily' && (!h.days.length || h.days.includes(new Date(`${d}T12:00`).getDay())) && !isDone(s, h, d)).length
      if (open) out.push({ key: `nudge/${d}`, at: at(d, f.habitNudge), title: 'Your garden', body: 'A few flowers are still waiting to bloom today.', taskId: null })
    }
  return out.filter((r) => r.at > from).sort((a, b) => a.at - b.at)
}
