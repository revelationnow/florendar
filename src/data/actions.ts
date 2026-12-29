import { useSyncExternalStore } from 'react'
import { toast } from '../ui/ui'
import { fmtMinutes, today, type Day } from './dates'
import { habitXp, isDone, valueFor, valueOn } from './stats'
import { getState, put, remove, restore } from './store'
import type { Habit, TableId } from './types'

export function setValue(h: Habit, day: Day, value: number) {
  put('logs', { id: `${h.id}:${day}`, habitId: h.id, day, value: Math.max(0, Math.round(value * 100) / 100), deleted: false })
}

/** A tap on a tile: counts go up a step, everything else flips between done and not done. */
export function tapHabit(h: Habit, day: Day) {
  const s = getState()
  const was = valueOn(s, h, day)
  const done = isDone(s, h, day)
  if (h.freq === 'weekly' && done && was < h.target) return toast(`${h.name} is already done this week`)
  if (h.kind === 'count' && !done) setValue(h, day, Math.min(h.target, was + stepOf(h)))
  else setValue(h, day, done ? 0 : h.target)
  const now = isDone(getState(), h, day)
  if (now && !done) toast(`${h.name} in bloom. +${habitXp(h)} XP`, () => setValue(h, day, was))
  else if (done && !now) toast(`${h.name} cleared`, () => setValue(h, day, was))
}
export const stepOf = (h: Habit) => (h.target >= 1000 ? 1000 : h.target >= 100 ? 10 : h.target > 12 ? 5 : 1)

export function habitStatus(h: Habit, day: Day) {
  const s = getState()
  const v = valueFor(s, h, day)
  const done = v >= h.target
  if (h.kind === 'check') return done ? 'Done' : h.freq === 'weekly' ? 'Once a week' : 'Not yet'
  if (h.kind === 'minutes') return done ? fmtMinutes(v) : `${fmtMinutes(v)} / ${fmtMinutes(h.target)}`
  const n = (x: number) => x.toLocaleString()
  return done ? `${n(v)} ${h.unit}` : `${n(v)} / ${n(h.target)} ${h.unit}`
}

export function removeWithUndo(table: TableId, id: string, name: string) {
  remove(table, id)
  toast(`${name} deleted`, () => restore(table, id))
}

/* ---------- focus timer: one at a time, survives a reload, belongs to this device ---------- */
export interface Timer { habitId: string; startedAt: number }
const KEY = 'planner.timer'
const subs = new Set<() => void>()
let timer: Timer | null = (() => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
})()
function setTimer(t: Timer | null) {
  timer = t
  try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY) } catch { /* works until closed */ }
  subs.forEach((f) => f())
}
export const useTimer = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => timer)

export function startTimer(h: Habit) {
  if (timer) stopTimer()
  setTimer({ habitId: h.id, startedAt: Date.now() })
}
export function stopTimer(save = true) {
  const t = timer
  setTimer(null)
  const h = t && getState().habits[t.habitId]
  if (!save || !t || !h) return
  const min = Math.floor((Date.now() - t.startedAt) / 60_000)
  if (!min) return toast('Under a minute, so nothing was logged')
  const day = today()
  const was = valueOn(getState(), h, day)
  setValue(h, day, was + min)
  toast(`${fmtMinutes(min)} of ${h.name} logged`, () => setValue(h, day, was))
}
