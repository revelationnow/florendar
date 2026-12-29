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
