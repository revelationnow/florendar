import { useEffect, useRef, useState } from 'react'
import { AREAS, COLORS } from '../data/areas'
import { addDays, relDay, startOfWeek, type Day } from '../data/dates'
import { getState, live, put, settingsOf, useDb } from '../data/store'
import { bucketNamed, bucketsOf, byUrgency, completeTask, dateOf, isLate, PRIORITIES, removeBucket, reopenTask, tagsOf } from '../data/tasks'
import type { Bucket, ColorId, Priority, Task } from '../data/types'
import { Swatches } from '../cards/HabitSheets'
import { AddTask, Steps, TaskCheck, TaskComposer, TaskForm, TaskMeta, TaskRow } from '../cards/TaskParts'
import { Icon } from '../ui/icons'
import { Choice, Empty, Field, IconButton, PageHead, Sheet } from '../ui/ui'

type View = 'list' | 'board'
type By = 'status' | 'bucket' | 'priority'
interface Prefs { view: View; by: By }
const KEY = 'planner.tasks'
const readPrefs = (): Prefs => { try { return { view: 'list', by: 'status', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { view: 'list', by: 'status' } } }

export function TasksPage({ day }: { day: Day }) {
  const s = useDb()
  const [prefs, setPrefs] = useState(readPrefs)
  const [q, setQ] = useState('')
  const [f, setF] = useState({ bucket: '', tag: '', area: '', priority: '' })
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState<Partial<Task> | null>(null)
  const [more, setMore] = useState<Partial<Task> | null>(null)
  const [bucket, setBucket] = useState<Bucket | 'new' | null>(null)
  const save = (p: Partial<Prefs>) => { const n = { ...prefs, ...p }; setPrefs(n); try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* only a preference */ } }
  const all = live(s, 'tasks')
  const buckets = bucketsOf(s)
  const tags = tagsOf(s)
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = all.filter((t) => {
    const hay = `${t.title} ${t.note} ${t.tags.map((x) => `#${x}`).join(' ')} ${t.steps.map((x) => x.title).join(' ')}`.toLowerCase()
    return words.every((w) => hay.includes(w)) && (!f.bucket || (t.bucketId ?? 'inbox') === f.bucket) && (!f.tag || t.tags.includes(f.tag))
      && (!f.area || t.area === f.area) && (!f.priority || t.priority === +f.priority)
  })
  const filtering = words.length > 0 || Object.values(f).some(Boolean)
  const left = all.filter((t) => !t.doneOn)
  const late = left.filter((t) => isLate(t, day)).length
  // A task added while filtering should still be on screen afterwards.
  const preset: Partial<Task> = { bucketId: f.bucket && f.bucket !== 'inbox' ? f.bucket : null, tags: f.tag ? [f.tag] : [], area: (f.area || null) as Task['area'], priority: (+f.priority || 0) as Priority }
  const pick = (k: keyof typeof f, label: string, options: [string, string][]) =>
    <select aria-label={label} className={f[k] ? 'on' : ''} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{label}</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
  return (
    <div className="page tasks-page">
      <PageHead kicker="Tasks" title="What needs doing" sub={`${left.length} open${late ? `, ${late} late` : ''}`}>
        <Choice label="View" value={prefs.view} onChange={(view) => save({ view })} options={[{ id: 'list', name: <><Icon name="list" size={16} />List</> }, { id: 'board', name: <><Icon name="board" size={16} />Board</> }]} />
      </PageHead>
      <div className="card"><TaskComposer preset={preset} onMore={setMore} /></div>
      <div className="filters">
        <label className="search"><Icon name="search" /><input type="search" aria-label="Search tasks" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="picks">
        {pick('bucket', 'Bucket', [['inbox', 'Inbox'], ...buckets.map((b) => [b.id, b.name] as [string, string])])}
        {tags.length > 0 && pick('tag', 'Tag', tags.map((t) => [t, `#${t}`]))}
        {pick('priority', 'Priority', [['3', 'High'], ['2', 'Medium'], ['1', 'Low']])}
        {pick('area', 'Life area', AREAS.map((a) => [a.id, a.name]))}
        {filtering && <button className="link" onClick={() => { setF({ bucket: '', tag: '', area: '', priority: '' }); setQ('') }}>Clear</button>}
        </div>
      </div>
      {prefs.view === 'list' ? <ListView list={list} day={day} filtering={filtering} onOpen={setOpen} />
        : <>
          <div className="board-by"><span>Columns</span><Choice label="Columns" value={prefs.by} onChange={(by) => save({ by })} options={[{ id: 'status', name: 'Status' }, { id: 'bucket', name: 'Bucket' }, { id: 'priority', name: 'Priority' }]} /></div>
          <Board list={list} by={prefs.by} day={day} buckets={buckets} onOpen={setOpen} onAdd={(p) => setAdding({ ...preset, ...p })} onBucket={setBucket} />
        </>}
      {open && s.tasks[open] && <TaskForm key={open} task={s.tasks[open]} onClose={() => setOpen(null)} />}
      {adding && <AddTask preset={adding} onClose={() => setAdding(null)} />}
      {more && <TaskForm preset={more} onClose={() => setMore(null)} />}
      {bucket && <BucketForm b={bucket === 'new' ? undefined : bucket} onClose={() => setBucket(null)} />}
    </div>
  )
}

/* ---------- list ---------- */
function ListView({ list, day, filtering, onOpen }: { list: Task[]; day: Day; filtering: boolean; onOpen: (id: string) => void }) {
  const [showDone, setShowDone] = useState(false)
  const s = useDb()
  const weekEnd = addDays(startOfWeek(day, settingsOf(s).weekStart), 6)
  const groups: [string, Task[]][] = [['Late', []], ['Today', []], ['Tomorrow', []], ['This week', []], ['Later', []], ['No date', []]]
  for (const t of list.filter((x) => !x.doneOn).sort(byUrgency)) {
    const d = dateOf(t)
    const i = isLate(t, day) ? 0 : !d ? 5 : d <= day ? 1 : d === addDays(day, 1) ? 2 : d <= weekEnd ? 3 : 4
    groups[i][1].push(t)
  }
  const done = list.filter((t) => t.doneOn).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!) || b.updatedAt - a.updatedAt)
  const any = groups.some(([, g]) => g.length)
  return (
    <div className="stack">
      {!any && <div className="card"><Empty icon={filtering ? 'search' : 'check'} text={filtering ? 'No open task matches.' : 'Nothing open. Type a task above to begin.'} /></div>}
      {groups.map(([name, g]) => g.length > 0 && <section key={name} className="card group"><h2 className={name === 'Late' ? 'late' : ''}>{name}<small>{g.length}</small></h2><ul className="task-list">{g.map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => onOpen(t.id)} />)}</ul></section>)}
      {done.length > 0 && <section className="card group"><button className="done-head" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><h2>Done<small>{done.length}</small></h2><Icon name="chevron" /></button>
        {showDone && <ul className="task-list">{done.slice(0, 60).map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => onOpen(t.id)} />)}</ul>}</section>}
    </div>
  )
}

/* ---------- board ---------- */
interface Column { id: string; name: string; color: string; tasks: Task[]; preset: Partial<Task>; bucket?: Bucket }

function columnsFor(list: Task[], by: By, day: Day, buckets: Bucket[]): Column[] {
  const open = list.filter((t) => !t.doneOn).sort((a, b) => a.order - b.order)
  if (by === 'bucket')
    return [{ id: 'inbox', name: 'Inbox', color: '#a9abc0', tasks: open.filter((t) => !t.bucketId || !buckets.some((b) => b.id === t.bucketId)), preset: { bucketId: null } },
      ...buckets.map((b) => ({ id: b.id, name: b.name, color: COLORS[b.color].petal, tasks: open.filter((t) => t.bucketId === b.id), preset: { bucketId: b.id }, bucket: b }))]
  if (by === 'priority')
    return [...PRIORITIES].reverse().map((p) => ({ id: String(p.id), name: p.id ? p.name : 'No priority', color: p.color, tasks: open.filter((t) => t.priority === p.id), preset: { priority: p.id } }))
  const recent = addDays(day, -13)
  return [
    { id: 'todo', name: 'To do', color: '#a9b4ff', tasks: open.filter((t) => t.status !== 'doing'), preset: { status: 'todo' } },
    { id: 'doing', name: 'Doing', color: '#ffc879', tasks: open.filter((t) => t.status === 'doing'), preset: { status: 'doing' } },
    { id: 'done', name: 'Done', color: '#9adbb4', tasks: list.filter((t) => t.doneOn && t.doneOn >= recent).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!) || b.updatedAt - a.updatedAt), preset: {} },
  ]
}

/** Puts `id` in a column, before the task `before` or at the end. */
function drop(id: string, by: By, col: Column, before: string | null) {
  const t = getState().tasks[id]
  if (!t) return
  if (by === 'status' && col.id === 'done') { if (!t.doneOn) completeTask(t); return }
  if (t.doneOn) reopenTask(t)
  const rest = col.tasks.filter((x) => x.id !== id)
  const i = before ? rest.findIndex((x) => x.id === before) : rest.length
  const lo = rest[i - 1]?.order
  const hi = rest[i]?.order
  const order = lo != null && hi != null ? (lo + hi) / 2 : lo != null ? lo + 1000 : hi != null ? hi - 1000 : t.order
  put('tasks', { id, order, ...col.preset })
}

interface Drag { id: string; x: number; y: number; dx: number; dy: number; w: number; col: string | null; before: string | null }

function Board({ list, by, day, buckets, onOpen, onAdd, onBucket }: { list: Task[]; by: By; day: Day; buckets: Bucket[]; onOpen: (id: string) => void; onAdd: (p: Partial<Task>) => void; onBucket: (b: Bucket | 'new') => void }) {
  const cols = columnsFor(list, by, day, buckets)
  const board = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const live = useRef<{ drag: Drag | null; cols: Column[]; stop: () => void }>({ drag: null, cols, stop: () => {} })
  live.current.cols = cols
  // Listening from the start, not only once a drag begins: browsers decide at first touch whether a page may stop a scroll.
  useEffect(() => {
    const b = board.current!
    const hold = (m: TouchEvent) => { if (live.current.drag) m.preventDefault() }
    b.addEventListener('touchmove', hold, { passive: false })
    return () => { b.removeEventListener('touchmove', hold); live.current.stop() }
  }, [])

  /** Mouse drags at once; a finger has to rest for a moment, so that scrolling still works. */
  const press = (e: React.PointerEvent<HTMLElement>, id: string) => {
    if (e.button || (e.target as HTMLElement).closest('.check, .steps')) return
    const box = e.currentTarget.getBoundingClientRect()
    const from = { x: e.clientX, y: e.clientY }
    const touch = e.pointerType !== 'mouse'
    let on = false
    let frame = 0
    const update = (d: Drag | null) => { live.current.drag = d; setDrag(d) }
    const begin = () => { on = true; navigator.vibrate?.(12); move(from.x, from.y); frame = requestAnimationFrame(edge) }
    const move = (x: number, y: number) => {
      const col = document.elementsFromPoint(x, y).map((n) => n.closest<HTMLElement>('[data-col]')).find(Boolean)
      const next = col && [...col.querySelectorAll<HTMLElement>('[data-task]')].filter((n) => n.dataset.task !== id).find((n) => { const r = n.getBoundingClientRect(); return y < r.top + r.height / 2 })
      update({ id, x, y, dx: from.x - box.x, dy: from.y - box.y, w: box.width, col: col?.dataset.col ?? null, before: next?.dataset.task ?? null })
    }
    // Scrolls the board while a card is held near its side.
    const edge = () => {
      const d = live.current.drag
      const b = board.current
      if (d && b) {
        const r = b.getBoundingClientRect()
        const by = d.x > r.right - 44 ? 9 : d.x < r.left + 44 ? -9 : 0
        if (by) { b.scrollLeft += by; move(d.x, d.y) }
      }
      frame = requestAnimationFrame(edge)
    }
    const wait = touch ? setTimeout(begin, 260) : undefined
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return
      const far = Math.hypot(m.clientX - from.x, m.clientY - from.y)
      if (on) move(m.clientX, m.clientY)
      else if (touch) { if (far > 9) stop() } else if (far > 5) begin()
    }
    const noMenu = (m: Event) => { if (touch) m.preventDefault() }
    const onUp = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return
      const d = live.current.drag
      const was = on
      stop()
      if (!was) return
      // The tap that ends a drag must not also open the card.
      const eat = (c: Event) => { c.stopPropagation(); c.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, { capture: true }), 60)
      const col = d?.col && live.current.cols.find((c) => c.id === d.col)
      if (col) drop(id, by, col, d.before)
    }
    const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape' && on) stop() }
    const stop = () => {
      clearTimeout(wait)
      cancelAnimationFrame(frame)
      on = false
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', stop)
      removeEventListener('contextmenu', noMenu); removeEventListener('keydown', onKey)
      update(null)
    }
    live.current.stop = stop
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', stop)
    addEventListener('contextmenu', noMenu); addEventListener('keydown', onKey)
  }

  const held = drag && list.find((t) => t.id === drag.id)
  return (
    <div className={drag ? 'kanban dragging' : 'kanban'} ref={board}>
      {cols.map((c) => (
        <section key={c.id} className={drag?.col === c.id ? 'kcol target' : 'kcol'} data-col={c.id} aria-label={c.name}>
          <header><i className="dot" style={{ background: c.color }} /><h2>{c.name}</h2><small>{c.tasks.length}</small>{c.bucket && <IconButton icon="more" label={`Edit ${c.name}`} size={16} onClick={() => onBucket(c.bucket!)} />}{c.id !== 'done' && <IconButton icon="plus" label={`Add to ${c.name}`} size={16} onClick={() => onAdd(c.preset)} />}</header>
          <div className="kcards">
            {c.tasks.map((t) => <div key={t.id}>
              {drag?.col === c.id && drag.before === t.id && c.id !== 'done' && <i className="slot" />}
              <KCard t={t} day={day} hideBucket={by === 'bucket'} ghost={drag?.id === t.id} onPress={(e) => press(e, t.id)} onOpen={() => onOpen(t.id)} />
            </div>)}
            {drag?.col === c.id && (!drag.before || c.id === 'done') && <i className="slot" />}
            {!c.tasks.length && !drag && <p className="hint">{c.id === 'done' ? 'Finished tasks from the last two weeks' : 'Nothing here'}</p>}
          </div>
        </section>
      ))}
      {by === 'bucket' && <button className="kcol new-col" onClick={() => onBucket('new')}><Icon name="plus" />New bucket</button>}
      {drag && held && <div className="kghost" style={{ width: drag.w, transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) rotate(2deg)` }}><KCard t={held} day={day} hideBucket={by === 'bucket'} /></div>}
    </div>
  )
}

function KCard({ t, day, hideBucket, ghost, onPress, onOpen }: { t: Task; day: Day; hideBucket: boolean; ghost?: boolean; onPress?: (e: React.PointerEvent<HTMLElement>) => void; onOpen?: () => void }) {
  const [open, setOpen] = useState(false)
  const done = t.steps.filter((x) => x.done).length
  return (
    <article className={`kcard ${t.doneOn ? 'done' : ''} ${ghost ? 'ghost' : ''}`} data-task={t.id} onPointerDown={onPress} title={t.day ? relDay(t.day, day) : undefined}>
      <TaskCheck t={t} />
      <button className="task-main" onClick={onOpen}><span>{t.title}</span><TaskMeta t={t} now={day} hideBucket={hideBucket} /></button>
      {t.steps.length > 0 && <button className="steps-btn wide" aria-expanded={open} aria-label={`Subtasks, ${done} of ${t.steps.length} done`} onClick={() => setOpen(!open)}><span className="bar"><i style={{ width: `${(done / t.steps.length) * 100}%` }} /></span>{done}/{t.steps.length}</button>}
      {open && <Steps t={t} />}
    </article>
  )
}

function BucketForm({ b, onClose }: { b?: Bucket; onClose: () => void }) {
  const [name, setName] = useState(b?.name ?? '')
  const [color, setColor] = useState<ColorId | null>(b?.color ?? null)
  return (
    <Sheet title={b ? 'Edit bucket' : 'New bucket'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; const id = b?.id ?? bucketNamed(name); put('buckets', { id, name: name.trim(), ...(color ? { color } : {}) }); onClose() }}>
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kitchen project" required maxLength={40} autoFocus={!b} /></Field>
        <div className="field"><span>Color</span><Swatches value={color ?? ''} onChange={setColor} /></div>
        <div className="form-end">{b && <button type="button" className="btn danger" onClick={() => { removeBucket(b); onClose() }}>Delete</button>}<button className="btn primary" disabled={!name.trim()}>Save</button></div>
      </form>
    </Sheet>
  )
}
