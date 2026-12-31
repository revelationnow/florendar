import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { today } from '../data/dates'
import { getState, settled, subscribe } from '../data/store'
import { applyTap, artOf, pinned, visionKey, widgetData, type WidgetTap } from '../data/widgets'

/** Keeps the Android home screen widgets (`Widgets.java`) and the planner in step. */
interface WidgetsPlugin {
  /** Taps on widgets the planner hasn't seen yet. */
  taps(): Promise<{ taps: string }>
  /** Shows new data, and forgets the taps up to and including number `done`. */
  update(o: { data: string; done: number }): Promise<void>
  pictures(): Promise<{ keys: string[] }>
  savePicture(o: { key: string; data: string }): Promise<void>
  keepPictures(o: { keys: string[] }): Promise<void>
  /** The page a widget opened the app for, once. */
  opened(): Promise<{ target: string | null }>
  add(o: { kind: string }): Promise<{ asked: boolean }>
  addListener(name: 'tap' | 'open', f: () => void): Promise<PluginListenerHandle>
}
const native = Capacitor.getPlatform() === 'android' ? registerPlugin<WidgetsPlugin>('Widgets') : null

export const hasWidgets = !!native
export const WIDGETS = [
  { id: 'habits', name: 'Habits', icon: 'sprout' }, { id: 'tasks', name: 'To do', icon: 'tasks' }, { id: 'water', name: 'Water', icon: 'droplets' }, { id: 'sleep', name: 'Sleep', icon: 'moon' },
  { id: 'mood', name: 'Mood', icon: 'heart' }, { id: 'goals', name: 'Goals', icon: 'target' }, { id: 'vision', name: 'Vision board', icon: 'image' }, { id: 'breathe', name: 'Breathe', icon: 'leaf' },
]
/** Asks Android to put a widget on the home screen. False when this home screen can't be asked. */
export const addWidget = async (kind: string) => (await native!.add({ kind })).asked

const LAST = 'planner.widget.tap'
/** Survives a crash between bringing a tap in and telling the widgets so, which would count a glass twice. */
const lastTap = () => { try { return Number(localStorage.getItem(LAST)) || 0 } catch { return 0 } }

let seen = lastTap()
let shown = ''
let running: Promise<void> | null = null
let again = false

async function round() {
  const { taps } = await native!.taps()
  for (const t of (JSON.parse(taps) as WidgetTap[]).filter((t) => t.n > seen)) {
    seen = t.n
    applyTap(t)
  }
  const done = seen
  await settled()
  try { localStorage.setItem(LAST, String(done)) } catch { /* only matters after a crash */ }
  const s = getState()
  const data = widgetData(s, today())
  await pictures(s)
  const text = JSON.stringify(data)
  if (text === shown && taps === '[]') return
  await native!.update({ data: text, done })
  shown = text
}

async function pictures(s: ReturnType<typeof getState>) {
  const flowers = [...new Set(Object.values(s.habits).filter((h) => !h.deleted && !h.archived).flatMap((h) => [artOf(h), `${artOf(h)}-open`]))]
  const visions = pinned(s)
  const wanted = [...flowers, ...visions.map(visionKey)]
  const { keys } = await native!.pictures()
  if (wanted.some((k) => !keys.includes(k))) {
    const draw = await import('./pictures')
    for (const k of flowers) if (!keys.includes(k)) await native!.savePicture({ key: k, data: await draw.flowerPicture(k) })
    // One picture that can't be read must not hold up the rest.
    for (const v of visions) if (!keys.includes(visionKey(v))) await draw.visionPicture(v).then((data) => native!.savePicture({ key: visionKey(v), data })).catch(() => {})
  }
  if (keys.some((k) => !wanted.includes(k))) await native!.keepPictures({ keys: wanted })
}

function refresh(): Promise<void> {
  if (running) { again = true; return running }
  running = round().catch((e) => console.warn('Widgets were not updated', e)).finally(() => {
    running = null
    if (again) { again = false; void refresh() }
  })
  return running
}

export function startWidgets(open: (target: string) => void) {
  if (!native) return
  let k: ReturnType<typeof setTimeout>
  const soon = () => { clearTimeout(k); k = setTimeout(() => void refresh(), 600) }
  subscribe(soon)
  document.addEventListener('visibilitychange', () => { clearTimeout(k); void refresh() })
  setInterval(() => { if (!document.hidden) void refresh() }, 60_000)
  const look = () => native.opened().then(({ target }) => { if (target) open(target) }, () => {})
  void native.addListener('tap', () => void refresh())
  void native.addListener('open', look)
  void look()
  void refresh()
}
