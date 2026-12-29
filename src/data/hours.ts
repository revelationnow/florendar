import type { Task } from './types'

export const toMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export interface Block<T> { item: T; from: number; to: number; lane: number; lanes: number }
/** Anything shorter is still drawn this long, so that its name can be read and tapped. */
const SHORTEST = 30

/** Side by side where they overlap, full width where they don't. Times are minutes of one day, 0 to 1440. */
export function layout<T>(items: { item: T; from: number; to: number }[]): Block<T>[] {
  const all = items.map((x) => {
    const from = Math.min(Math.max(0, x.from), 1440 - SHORTEST)
    return { ...x, from, to: Math.min(1440, Math.max(x.to, from + SHORTEST)), lane: 0, lanes: 1 }
  }).sort((a, b) => a.from - b.from || b.to - a.to)
  let group: Block<T>[] = []
  let end = -1
  const close = () => { const n = Math.max(0, ...group.map((b) => b.lane + 1)); for (const b of group) b.lanes = n; group = [] }
  for (const b of all) {
    if (b.from >= end) close()
    while (group.some((o) => o.lane === b.lane && o.to > b.from)) b.lane++
    group.push(b)
    end = Math.max(end, b.to)
  }
  close()
  return all
}

/** The part of a task that falls on a day; `late` is for the day after, when it runs past midnight. */
export function part(t: Pick<Task, 'time' | 'minutes'>, late = false): { from: number; to: number } | null {
  if (!t.time) return null
  const from = toMinutes(t.time)
  const to = from + (t.minutes || SHORTEST)
  if (!late) return { from, to: Math.min(1440, to) }
  return to > 1440 ? { from: 0, to: Math.min(1440, to - 1440) } : null
}
