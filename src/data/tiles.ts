import type { Box, Screen, Settings, TileLook } from './types'

/** Tiles sit on rows this high. A tile's rows include the gap below it, so edges line up. */
export const ROW = 20
export const GAP = 14
export const MIN_H = 106
export const SCREENS: { id: Screen; from: number; minW: number }[] = [{ id: 'wide', from: 1181, minW: 3 }, { id: 'mid', from: 720, minW: 4 }, { id: 'phone', from: 0, minW: 12 }]
export const screenFor = (width: number) => SCREENS.find((s) => width >= s.from)!.id

/** The menu's choices, in columns on a computer (wide) and a tablet (mid). */
export const SIZES: { id: NonNullable<TileLook['size']>; name: string; wide: number; mid: number }[] = [
  { id: 's', name: 'Small', wide: 4, mid: 6 }, { id: 'm', name: 'Medium', wide: 6, mid: 6 }, { id: 'l', name: 'Large', wide: 8, mid: 12 }, { id: 'full', name: 'Full width', wide: 12, mid: 12 },
]
/** Usual columns, and the height the usual layout is lined up on. Content that needs more gets more. */
const USUAL: Record<string, { wide: number; mid: number; h: number; hMid?: number }> = {
  habits: { wide: 8, mid: 12, h: 580 }, water: { wide: 4, mid: 6, h: 400 }, mood: { wide: 4, mid: 6, h: 180 }, timeline: { wide: 8, mid: 12, h: 400, hMid: 260 }, tasks: { wide: 4, mid: 6, h: 400 },
  shelf: { wide: 8, mid: 12, h: 400 }, sleep: { wide: 4, mid: 6, h: 400 }, forest: { wide: 4, mid: 6, h: 580, hMid: 440 }, breathe: { wide: 4, mid: 6, h: 340 }, balance: { wide: 4, mid: 6, h: 340 },
  consistency: { wide: 8, mid: 12, h: 240 }, goals: { wide: 4, mid: 6, h: 340 }, vision: { wide: 5, mid: 6, h: 340 }, countdown: { wide: 3, mid: 6, h: 340 }, money: { wide: 12, mid: 12, h: 240 },
}
export const TILE_IDS = Object.keys(USUAL)

export function boxOf(id: string, screen: Screen, look?: TileLook): { w: number; h: number | null } {
  if (screen === 'phone') return { w: 12, h: look?.box?.phone?.h ?? null }
  const own = look?.box?.[screen]
  return { w: own?.w ?? SIZES.find((s) => s.id === look?.size)?.[screen] ?? USUAL[id]?.[screen] ?? 6, h: own?.h ?? null }
}
export const usualHeight = (id: string, screen: Screen) => (screen === 'mid' ? USUAL[id]?.hMid : undefined) ?? USUAL[id]?.h ?? 0
export const isResized = (look?: TileLook) => !!look?.size || Object.values(look?.box ?? {}).some((b) => b.w != null || b.h != null)

/** Keeps a dragged size within the grid. On phones only the height counts. */
export function snapBox(screen: Screen, w: number, h: number): Box {
  const min = SCREENS.find((s) => s.id === screen)!.minW
  const height = Math.min(1400, Math.max(MIN_H, Math.round((h + GAP) / ROW) * ROW - GAP))
  return screen === 'phone' ? { h: height } : { w: Math.min(12, Math.max(min, Math.round(w))), h: height }
}
export const withBox = (s: Settings, id: string, screen: Screen, box: Box) => withLook(s, id, { box: { ...s.looks[id]?.box, [screen]: { ...s.looks[id]?.box?.[screen], ...box } } })

/** Every tile in the chosen order. One added in a later version takes its place after its usual neighbour. */
export function arranged(order: string[]): string[] {
  const out = order.filter((id, i) => TILE_IDS.includes(id) && order.indexOf(id) === i)
  TILE_IDS.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(TILE_IDS[i - 1]) + 1 : 0, 0, id) })
  return out
}

/** Moves `id` to where `target` is. */
export function moved(order: string[], id: string, target: string): string[] {
  const from = order.indexOf(id)
  const to = order.indexOf(target)
  if (from < 0 || to < 0 || from === to) return order
  const next = order.filter((x) => x !== id)
  next.splice(to, 0, id)
  return next
}

export const withLook = (s: Settings, id: string, look: Partial<TileLook>) => ({ ...s.looks, [id]: { ...s.looks[id], ...look } })

/* ---------- following the time of day ---------- */
export const PARTS = [
  { id: 0, name: 'Morning', from: 5 }, { id: 1, name: 'Afternoon', from: 12 }, { id: 2, name: 'Evening', from: 17 }, { id: 3, name: 'Night', from: 22 },
]
export const partAt = (minute: number) => (PARTS.findLast((p) => minute >= p.from * 60) ?? PARTS[3]).id
export const TOP_RANK = 4
/** Morning, afternoon, evening, night. */
const USUAL_RANK: Record<string, number[]> = {
  sleep: [4, 0, 0, 1], habits: [3, 4, 4, 2], tasks: [2, 4, 3, 1], water: [2, 4, 3, 1], timeline: [3, 3, 2, 1], mood: [3, 1, 3, 2],
  breathe: [1, 1, 2, 4], shelf: [1, 1, 2, 4], vision: [2, 1, 1, 2], goals: [2, 2, 1, 1],
}
export const rankOf = (s: Settings, id: string, part: number) => s.rank[id]?.[part] ?? USUAL_RANK[id]?.[part] ?? 1
export const withRank = (s: Settings, id: string, part: number, value: number) =>
  ({ ...s.rank, [id]: PARTS.map((p) => (p.id === part ? value : rankOf(s, id, p.id))) })

/** The tiles as they stand in a part of the day: highest priority first, and as arranged by hand among equals. */
export function orderIn(s: Settings, part: number): string[] {
  const all = arranged(s.order)
  return s.follow ? [...all].sort((a, b) => rankOf(s, b, part) - rankOf(s, a, part)) : all
}

/**
 * What to save so that `id` stays where it was put in `order`. With tiles following the day this only
 * gives it the priority of its new neighbour in this part of the day, so the other parts keep theirs.
 */
export function placed(s: Settings, part: number, order: string[], id: string): Partial<Settings> {
  if (!s.follow) return { order }
  const at = order.indexOf(id)
  const beside = order[at ? at - 1 : 1]
  const all = arranged(s.order).filter((x) => x !== id)
  all.splice(all.indexOf(beside) + (at ? 1 : 0), 0, id)
  return { order: all, rank: withRank(s, id, part, rankOf(s, beside, part)) }
}
