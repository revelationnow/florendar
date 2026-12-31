import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { setSettings, settingsOf, useDb } from '../data/store'
import { boxOf, GAP, isResized, moved, orderIn, partAt, PARTS, placed, rankOf, ROW, screenFor, SIZES, snapBox, TOP_RANK, usualHeight, withBox, withLook, withRank } from '../data/tiles'
import type { Box, Screen, TileLook } from '../data/types'
import { Icon } from '../ui/icons'
import { tintVars } from '../ui/theme'
import { Choice, Sheet, TileGrip, toast } from '../ui/ui'

export interface Tile { id: string; name: string; view: React.ReactNode }

/** Tiles whose picture is the tile, so a plain color would hide it. */
const OWN_COLORS = ['habits', 'timeline', 'countdown']
const STANDARD = '#2f3150'

/** An empty stretch below a tile up to this high is filled by the tile above it. */
const FILL = 240

const useScreen = (): Screen => useSyncExternalStore((f) => { addEventListener('resize', f); return () => removeEventListener('resize', f) }, () => screenFor(innerWidth))

/**
 * Gives every tile the rows it needs, so that each has its own height and later tiles close the holes.
 * Tiles nobody resized take the height of their content, rounded up, and stretch over small gaps below them.
 */
function layOut(grid: HTMLElement, screen: Screen, height: (id: string) => number | null) {
  const cells = [...grid.children].filter((n): n is HTMLElement => n instanceof HTMLElement && !!n.dataset.tile)
  if (screen === 'phone') return
  const id = (c: HTMLElement) => c.dataset.tile!
  const rows = (c: HTMLElement, n: number) => c.style.setProperty('--rows', String(n))
  grid.classList.add('measuring')
  const needs = cells.map((c) => (c.firstElementChild as HTMLElement).offsetHeight)
  grid.classList.remove('measuring')
  const spans = cells.map((c, i) => { const h = height(id(c)); return Math.ceil((h != null ? h + GAP : Math.max(usualHeight(id(c), screen), needs[i] + GAP)) / ROW) })
  cells.forEach((c, i) => rows(c, spans[i]))
  const at = cells.map((c, i) => ({ left: c.offsetLeft, right: c.offsetLeft + c.offsetWidth, top: c.offsetTop, bottom: c.offsetTop + spans[i] * ROW }))
  const end = Math.max(...at.map((b) => b.bottom))
  at.forEach((b, i) => {
    if (height(id(cells[i])) != null) return
    const below = at.filter((x) => x !== b && x.left < b.right && x.right > b.left && x.top >= b.bottom).map((x) => x.top)
    const room = (below.length ? Math.min(...below) : end) - b.bottom
    if (room > 0 && room <= FILL) rows(cells[i], spans[i] + Math.round(room / ROW))
  })
}

/** The part of the day the tiles are laid out for. It doesn't change under someone's hands: only on coming back, or after a few quiet minutes. */
function usePart() {
  const now = () => { const d = new Date(); return partAt(d.getHours() * 60 + d.getMinutes()) }
  const [part, setPart] = useState(now)
  useEffect(() => {
    let touched = Date.now()
    const busy = () => { touched = Date.now() }
    const back = () => { if (!document.hidden) setPart(now()) }
    const quiet = setInterval(() => { if (Date.now() - touched > 180_000 && !document.querySelector('dialog[open]')) setPart(now()) }, 30_000)
    const signs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const
    for (const x of signs) addEventListener(x, busy, { passive: true })
    document.addEventListener('visibilitychange', back)
    return () => { clearInterval(quiet); for (const x of signs) removeEventListener(x, busy); document.removeEventListener('visibilitychange', back) }
  }, [])
  return part
}

/** The Today tiles. The handle in each title bar drags the tile, a tap on it opens size, color and hide, and the corner resizes it. */
export function Tiles({ tiles }: { tiles: Tile[] }) {
  const f = settingsOf(useDb())
  const [held, setHeld] = useState<string | null>(null)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const chip = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const last = useRef<string | null>(null)
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])

  const screen = useScreen()
  const grid = useRef<HTMLDivElement>(null)
  const [sizing, setSizing] = useState<{ id: string; box: Box } | null>(null)
  const boxFor = (id: string) => { const b = boxOf(id, screen, f.looks[id]); return sizing?.id === id ? { ...b, ...sizing.box } : b }
  const heights = useRef(boxFor)
  heights.current = boxFor
  const lay = useRef(() => {})
  lay.current = () => { if (grid.current) layOut(grid.current, screen, (id) => heights.current(id).h) }
  useLayoutEffect(() => lay.current())
  useEffect(() => {
    // Things that change a tile's content without coming through here: opened subtasks, fonts arriving, a wider window.
    let frame = 0
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => lay.current()) }
    const inside = new MutationObserver(soon)
    inside.observe(grid.current!, { childList: true, subtree: true, characterData: true })
    let width = 0
    const outside = new ResizeObserver(([e]) => { if (e.contentRect.width !== width) { width = e.contentRect.width; soon() } })
    outside.observe(grid.current!)
    document.fonts?.ready.then(soon)
    return () => { cancelAnimationFrame(frame); inside.disconnect(); outside.disconnect() }
  }, [])

  const part = usePart()
  const order = draft ?? orderIn(f, part)
  const shown = order.filter((id) => !f.hidden.includes(id))
  const tile = (id: string) => tiles.find((t) => t.id === id)!

  // Phones fold the tiles to their title bars during a drag, as some are taller than the screen. The held one stays under the finger.
  useLayoutEffect(() => {
    const id = held ?? last.current
    last.current = held
    if (!id || !matchMedia('(max-width: 719px)').matches) return
    const el = document.querySelector(`[data-tile="${id}"]`)
    if (el) document.querySelector('main')!.scrollTop += el.getBoundingClientRect().top - (pointer.current.y - 30)
  }, [held])

  const press = (e: React.PointerEvent<HTMLElement>, id: string) => {
    if (e.button) return
    const main = document.querySelector('main')!
    const from = { x: e.clientX, y: e.clientY }
    let now = order
    let on = false
    let swapped = { x: -99, y: -99, at: 0 }
    let frame = 0
    pointer.current = from
    const place = () => { if (chip.current) chip.current.style.transform = `translate(${pointer.current.x + 14}px, ${pointer.current.y - 20}px)` }
    const look = () => {
      const at = pointer.current
      // The tiles have just moved under the pointer, so it has to travel a little before it counts again.
      if (performance.now() - swapped.at < 180 || Math.hypot(at.x - swapped.x, at.y - swapped.y) < 26) return
      const hit = document.elementsFromPoint(at.x, at.y).map((n) => n.closest<HTMLElement>('[data-tile]')).find(Boolean)?.dataset.tile
      if (!hit || hit === id) return
      swapped = { ...at, at: performance.now() }
      now = moved(now, id, hit)
      setDraft(now)
    }
    const step = () => {
      const r = main.getBoundingClientRect()
      const y = pointer.current.y
      const by = y > r.bottom - 70 ? 11 : y < r.top + 60 ? -11 : 0
      const was = main.scrollTop
      if (by) main.scrollTop += by
      if (main.scrollTop !== was) { swapped = { ...swapped, x: -99, y: -99 }; look() }
      place()
      frame = requestAnimationFrame(step)
    }
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return
      pointer.current = { x: m.clientX, y: m.clientY }
      if (!on) {
        if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < 6) return
        on = true
        swapped = { ...pointer.current, at: performance.now() }
        navigator.vibrate?.(10)
        setDraft(now)
        setHeld(id)
        frame = requestAnimationFrame(step)
      }
      look()
    }
    const finish = (keep: boolean) => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key)
      stop.current = () => {}
      if (!on) return
      // The click that ends a drag must not open the menu.
      const eat = (c: Event) => { c.stopPropagation(); c.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, { capture: true }), 60)
      if (keep && now.join() !== order.join()) setSettings(placed(f, part, now, id))
      setDraft(null)
      setHeld(null)
    }
    const up = (m: PointerEvent) => { if (m.pointerId === e.pointerId) finish(true) }
    const cancel = (m: PointerEvent) => { if (m.pointerId === e.pointerId) finish(false) }
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') finish(false) }
    stop.current = () => finish(false)
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key)
  }
  const nudge = (e: React.KeyboardEvent, id: string) => {
    const by = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0
    const next = shown[shown.indexOf(id) + by]
    if (!by) return
    e.preventDefault()
    if (next) setSettings(placed(f, part, moved(order, id, next), id))
  }

  const resize = (e: React.PointerEvent<HTMLElement>, id: string) => {
    if (e.button) return
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    const main = document.querySelector('main')!
    const cell = e.currentTarget.closest<HTMLElement>('[data-tile]')!
    const from = { x: e.clientX, y: e.clientY, w: cell.offsetWidth, h: cell.offsetHeight, scroll: main.scrollTop }
    const column = (grid.current!.clientWidth + GAP) / 12
    let at = { x: from.x, y: from.y }
    let box: Box | null = null
    // Changing only the width leaves the height to the content, until the height is dragged too.
    let tall = screen === 'phone' || boxFor(id).h != null
    let frame = 0
    const update = () => {
      const dx = at.x - from.x
      const dy = at.y - from.y + main.scrollTop - from.scroll
      if (!box && Math.hypot(dx, dy) < 5) return
      tall ||= Math.abs(dy) >= ROW / 2
      const { w, h } = snapBox(screen, (from.w + dx + GAP) / column, from.h + dy)
      const next = { ...(w != null && { w }), ...(tall && { h }) }
      if (box && box.w === next.w && box.h === next.h) return
      box = next
      setSizing({ id, box })
    }
    const step = () => {
      const r = main.getBoundingClientRect()
      const by = at.y > r.bottom - 40 ? 9 : at.y < r.top + 30 ? -9 : 0
      if (by) { main.scrollTop += by; update() }
      frame = requestAnimationFrame(step)
    }
    const move = (m: PointerEvent) => { if (m.pointerId === e.pointerId) { at = { x: m.clientX, y: m.clientY }; update() } }
    const finish = (keep: boolean) => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key)
      stop.current = () => {}
      if (keep && box) setSettings({ looks: withBox(f, id, screen, box) })
      setSizing(null)
    }
    const up = (m: PointerEvent) => { if (m.pointerId === e.pointerId) finish(true) }
    const cancel = (m: PointerEvent) => { if (m.pointerId === e.pointerId) finish(false) }
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') finish(false) }
    stop.current = () => finish(false)
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key)
    frame = requestAnimationFrame(step)
  }
  const stretch = (e: React.KeyboardEvent<HTMLElement>, id: string) => {
    const dw = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const dh = e.key === 'ArrowUp' ? -ROW : e.key === 'ArrowDown' ? ROW : 0
    if (!dw && !dh) return
    e.preventDefault()
    const cell = e.currentTarget.closest<HTMLElement>('[data-tile]')!
    const box = snapBox(screen, boxFor(id).w + dw, cell.offsetHeight + dh)
    setSettings({ looks: withBox(f, id, screen, dw ? { w: box.w } : { h: box.h }) })
  }

  return (
    <div className="tiles-grid" ref={grid}>
      {shown.map((id) => {
        const look = f.looks[id]
        const { name, view } = tile(id)
        const box = boxFor(id)
        const grip = <button type="button" className="grip" aria-label={`${name} tile. Drag or use the arrow keys to move it, press for options.`} title="Drag to move, click for options" onPointerDown={(e) => press(e, id)} onKeyDown={(e) => nudge(e, id)} onClick={() => setMenu(id)}><Icon name="grip" size={17} /></button>
        return (
          <div key={id} data-tile={id} className={`cell c-${id}${look?.color ? ' tinted' : ''}${held === id ? ' held' : ''}${box.h != null ? ' sized' : ''}${sizing?.id === id ? ' sizing' : ''}`} style={{ '--w': box.w, '--h': box.h != null ? `${box.h}px` : 'auto', ...(look?.color ? tintVars(look.color) : {}) } as React.CSSProperties}>
            <TileGrip.Provider value={grip}>{view}</TileGrip.Provider>
            <button type="button" className="corner" aria-label={`Resize ${name}. Drag, or use the arrow keys.`} title="Drag to resize, double-click for the usual size" onPointerDown={(e) => resize(e, id)} onKeyDown={(e) => stretch(e, id)} onDoubleClick={() => setSettings({ looks: withLook(f, id, { box: undefined, size: undefined }) })}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M11 1v6a4 4 0 0 1-4 4H1" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></svg></button>
          </div>
        )
      })}
      {held && <div className="drag-chip" ref={chip} aria-hidden="true"><Icon name="grip" size={15} />{tile(held).name}</div>}
      {menu && <TileMenu id={menu} name={tile(menu).name} onClose={() => setMenu(null)} />}
    </div>
  )
}

function TileMenu({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const f = settingsOf(useDb())
  const look = f.looks[id]
  const screen = useScreen()
  const { w } = boxOf(id, screen, look)
  const set = (x: Partial<TileLook>) => setSettings({ looks: withLook(f, id, x) })
  const hide = () => {
    setSettings({ hidden: [...f.hidden, id] })
    toast(`${name} is hidden. Settings can bring it back.`, () => setSettings({ hidden: f.hidden }))
    onClose()
  }
  return (
    <Sheet title={name} onClose={onClose}>
      {screen !== 'phone' && <div className="field"><span>Width</span><Choice label="Width" value={SIZES.find((s) => s[screen] === w)?.id ?? ''} onChange={(size) => setSettings({ looks: withBox(f, id, screen, { w: SIZES.find((s) => s.id === size)![screen] }) })} options={SIZES.filter((s, i, all) => all.findIndex((x) => x[screen] === s[screen]) === i).map((s) => ({ id: s.id as string, name: s.name }))} /></div>}
      {!OWN_COLORS.includes(id) && <div className="field"><span>Color</span><div className="pickers"><label><input type="color" aria-label="Tile color" value={look?.color ?? STANDARD} onChange={(e) => set({ color: e.target.value })} />{look?.color ? 'Change' : 'Pick a color'}</label>{look?.color && <button className="btn" onClick={() => set({ color: undefined })}>Use the usual color</button>}</div></div>}
      <FollowToggle />
      {f.follow && <div className="ranks">{PARTS.map((p) => <RankSlider key={p.id} id={id} part={p.id} name={p.name} />)}</div>}
      <p className="hint">Drag the handle beside the title to move this tile, or its bottom right corner to resize it.</p>
      {isResized(look) && <button className="btn" onClick={() => set({ box: undefined, size: undefined })}>Use the usual size</button>}
      <div className="form-end"><button className="btn danger" onClick={hide}><Icon name="hide" size={16} />Hide this tile</button><button className="btn primary" onClick={onClose}>Done</button></div>
    </Sheet>
  )
}

const RANKS = ['Lowest', 'Low', 'Middle', 'High', 'Top']
function RankSlider({ id, part, name }: { id: string; part: number; name: string }) {
  const f = settingsOf(useDb())
  const v = rankOf(f, id, part)
  return <label className="rank"><span>{name}</span><input type="range" min="0" max={TOP_RANK} step="1" value={v} aria-valuetext={RANKS[v]} style={{ '--v': `${(v / TOP_RANK) * 100}%` } as React.CSSProperties} onChange={(e) => setSettings({ rank: withRank(f, id, part, +e.target.value) })} /><small>{RANKS[v]}</small></label>
}

export function FollowToggle() {
  const f = settingsOf(useDb())
  return <label className="toggle"><input type="checkbox" checked={f.follow} onChange={(e) => setSettings({ follow: e.target.checked })} />Follow the time of day</label>
}

const clock = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })
/** Every tile's priority in one part of the day. */
export function PrioritySheet({ tiles, onClose }: { tiles: { id: string; name: string }[]; onClose: () => void }) {
  const f = settingsOf(useDb())
  const [part, setPart] = useState(() => { const d = new Date(); return partAt(d.getHours() * 60 + d.getMinutes()) })
  // Sorted once per part, so that a row doesn't jump away from the finger on its slider.
  const [rows, setRows] = useState(() => orderIn(f, part))
  const show = (p: number) => { setPart(p); setRows(orderIn(f, p)) }
  return (
    <Sheet title="Tile priorities" onClose={onClose}>
      <Choice label="Part of the day" value={part} onChange={show} options={PARTS} />
      <p className="hint">{PARTS[part].name} is {clock(PARTS[part].from)} to {clock(PARTS[(part + 1) % 4].from)}. Tiles with a higher priority come first.</p>
      <div className="ranks">{rows.filter((id) => !f.hidden.includes(id)).map((id) => <RankSlider key={id} id={id} part={part} name={tiles.find((t) => t.id === id)!.name} />)}</div>
      <div className="form-end">{Object.keys(f.rank).length > 0 && <button className="btn" onClick={() => { const rank = f.rank; setSettings({ rank: {} }); setRows(orderIn({ ...f, rank: {} }, part)); toast('Back to the usual priorities', () => setSettings({ rank })) }}>Use the usual ones</button>}<button className="btn primary" onClick={onClose}>Done</button></div>
    </Sheet>
  )
}
