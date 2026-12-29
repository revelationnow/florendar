import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import type { Scheme } from '../data/types'

export const SCHEMES: { id: string; name: string; colors: Scheme }[] = [
  { id: 'twilight', name: 'Twilight', colors: { bg: '#121318', card: '#1b1c24', ink: '#f2f0ec', accent: '#a9b4ff', warm: '#f0b07a' } },
  { id: 'midnight', name: 'Midnight', colors: { bg: '#000000', card: '#111216', ink: '#ffffff', accent: '#7cc4ff', warm: '#ffc46b' } },
  { id: 'forest', name: 'Forest', colors: { bg: '#0f1713', card: '#19251e', ink: '#eef3e8', accent: '#9bd8a6', warm: '#e8c072' } },
  { id: 'ocean', name: 'Ocean', colors: { bg: '#0c1620', card: '#152433', ink: '#eaf3f8', accent: '#76d2dd', warm: '#ffb78f' } },
  { id: 'plum', name: 'Plum', colors: { bg: '#19111c', card: '#271b2c', ink: '#f7edf5', accent: '#e9a3d6', warm: '#ffc08a' } },
  { id: 'ember', name: 'Ember', colors: { bg: '#1a1210', card: '#281c18', ink: '#f8ede4', accent: '#ff9f7d', warm: '#f5ca70' } },
  { id: 'paper', name: 'Paper', colors: { bg: '#f1ece2', card: '#fffcf5', ink: '#26242c', accent: '#4c56b8', warm: '#854611' } },
  { id: 'blossom', name: 'Blossom', colors: { bg: '#f8e9ee', card: '#fffafb', ink: '#33222c', accent: '#a83a6d', warm: '#7a4513' } },
  { id: 'mist', name: 'Mist', colors: { bg: '#e4ebf0', card: '#fbfdfe', ink: '#1d2830', accent: '#1f6583', warm: '#7a4716' } },
]
export const DEFAULT_SCHEME = SCHEMES[0].colors

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const hex = (c: Rgb) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`
export const mix = (a: string, b: string, share: number) => { const x = rgb(a); const y = rgb(b); return hex(x.map((n, i) => n + (y[i] - n) * share) as Rgb) }
const light = (c: string) => { const [r, g, b] = rgb(c).map((n) => { const v = n / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const isHex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)

/** The same color, moved towards white or black only as far as it takes to be read on every one of `on`. */
export function readable(color: string, on: string[], ratio = 4.5): string {
  const enough = (c: string) => Math.min(...on.map((b) => contrast(c, b))) >= ratio
  if (enough(color)) return color
  const reach = (end: string) => { for (let i = 1; i <= 20; i++) { const c = mix(color, end, i / 20); if (enough(c)) return { c, i } } return null }
  const up = reach('#ffffff')
  const down = reach('#000000')
  if (up && down) return up.i <= down.i ? up.c : down.c
  return (up ?? down)?.c ?? (Math.min(...on.map((b) => contrast('#ffffff', b))) > Math.min(...on.map((b) => contrast('#000000', b))) ? '#ffffff' : '#000000')
}

/** What a scheme turns into on the page. Text is adjusted where the picked colors would be hard to read. */
export function schemeVars(picked: Scheme): Record<string, string> {
  const c = { ...DEFAULT_SCHEME }
  for (const k of Object.keys(c) as (keyof Scheme)[]) if (isHex(picked[k])) c[k] = picked[k]
  // A page and cards on opposite sides of grey can't share one text color, so the page follows the cards.
  const best = (b: string) => (contrast('#ffffff', b) > contrast('#000000', b) ? 'dark' : 'light')
  const bg = best(c.bg) === best(c.card) ? c.bg : mix(c.card, c.bg, 0.12)
  const ink = readable(c.ink, [bg, c.card, mix(c.card, c.ink, 0.14)], 7)
  const on = [bg, c.card, mix(c.card, ink, 0.07)]
  const dark = best(c.card) === 'dark'
  const accent = readable(c.accent, on, 3.2)
  return {
    '--bg': bg, '--card': c.card, '--page-ink': ink, '--page-soft': readable(mix(ink, c.card, 0.27), [...on, mix(c.card, accent, 0.2)], 4.6),
    '--accent': accent, '--on-accent': readable(dark ? '#181a2b' : '#ffffff', [accent], 4.6), '--link': readable(mix(accent, ink, 0.15), on),
    '--warm': readable(c.warm, [...on, mix(c.card, c.warm, 0.26)]), '--good': readable('#9adbb4', on), '--bad': readable('#ff9d94', [...on, mix(c.card, '#ff9d94', 0.14)]),
    '--rest': dark ? '24%' : '72%', '--deep': dark ? '0%' : '52%', 'color-scheme': dark ? 'dark' : 'light',
  }
}
/** True when some picked color is not shown exactly as picked. */
export const wasAdjusted = (c: Scheme) => { const v = schemeVars(c); return v['--page-ink'] !== c.ink || v['--accent'] !== c.accent || v['--warm'] !== c.warm || v['--bg'] !== c.bg }

let shown = ''
export function applyScheme(c: Scheme) {
  const vars = schemeVars(c)
  const key = JSON.stringify(vars)
  if (key === shown) return
  shown = key
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', vars['--bg'])
  if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: vars['color-scheme'] === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
}

/** A tile's own color, as a gradient dark enough for its light text. */
export const tintVars = (color: string) => {
  const a = readableUnder('#f2f0ec', color)
  return { '--tint-a': a, '--tint-b': readableUnder('#f2f0ec', mix(a, '#17182b', 0.28)) }
}
function readableUnder(text: string, back: string) {
  let c = back
  for (let i = 1; i <= 20 && contrast(text, c) < 6; i++) c = mix(back, '#0c0d16', i / 20)
  return c
}
