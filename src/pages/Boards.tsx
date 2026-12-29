import { useRef, useState } from 'react'
import { AREAS, COLORS } from '../data/areas'
import { ARTS, VisionArt } from '../art/VisionArt'
import { removeWithUndo } from '../data/actions'
import { addDays, fmtShort, startOfWeek, type Day } from '../data/dates'
import { activeHabits, dayScore, isDone, streak } from '../data/stats'
import { live, put, settingsOf, useDb } from '../data/store'
import type { AreaId, Note, Reset, Vision } from '../data/types'
import { HabitTile } from '../cards/garden'
import { HabitDetail, HabitForm, Swatches } from '../cards/HabitSheets'
import { GoalRow } from '../cards/life'
import { GoalDetail, GoalForm } from './Goals'
import { AddTask, TaskForm, TaskRow } from '../cards/TaskParts'
import { byUrgency, dateOf } from '../data/tasks'
import { Icon } from '../ui/icons'
import { Card, Empty, Field, IconButton, PageHead, Sheet, toast } from '../ui/ui'

/* ---------- vision board ---------- */
/** Phone photos are several MB; this keeps them small enough to store and, later, sync. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1000 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}

export function VisionPage() {
  const all = live(useDb(), 'visions').sort((a, b) => a.order - b.order)
  const [open, setOpen] = useState<Vision | 'new' | null>(null)
  return (
    <div className="page">
      <PageHead kicker="Vision board" title="The life you're heading for"><button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus" />Add a picture</button></PageHead>
      {all.length ? <div className="pinboard">{all.map((v, i) => <button key={v.id} className="polaroid" style={{ rotate: `${[-2.5, 1.8, -1, 2.6, -1.8][i % 5]}deg` }} onClick={() => setOpen(v)}>{v.image ? <img src={v.image} alt={v.caption} /> : <VisionArt art={v.art ?? 'sunset'} />}<span>{v.caption}</span></button>)}</div>
        : <div className="card"><Empty icon="image" text="Pin places, people and small scenes you want more of." action={<button className="btn" onClick={() => setOpen('new')}>Add the first</button>} /></div>}
      {open && <VisionForm v={open === 'new' ? undefined : open} all={all} onClose={() => setOpen(null)} />}
    </div>
  )
}
function VisionForm({ v, all, onClose }: { v?: Vision; all: Vision[]; onClose: () => void }) {
  const [f, set] = useState({ caption: v?.caption ?? '', art: v ? v.art : ('sunset' as string | null), image: v?.image ?? null })
  const file = useRef<HTMLInputElement>(null)
  const i = v ? all.findIndex((x) => x.id === v.id) : -1
  const swap = (j: number) => { const o = all[j]; if (!v || !o) return; put('visions', { id: v.id, order: o.order }); put('visions', { id: o.id, order: v.order }); onClose() }
  return (
    <Sheet title={v ? 'Edit picture' : 'Add a picture'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); put('visions', { ...f, id: v?.id, caption: f.caption.trim(), order: v?.order ?? Date.now() }); onClose() }}>
        <div className="vision-preview">{f.image ? <img src={f.image} alt="" /> : <VisionArt art={f.art ?? 'sunset'} />}</div>
        <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const x = e.target.files?.[0]; if (!x) return; try { const image = await shrink(x); set((p) => ({ ...p, image, art: null })) } catch { toast("That picture couldn't be opened") } }} />
        <button type="button" className="btn block" onClick={() => file.current?.click()}><Icon name="image" />Choose a photo</button>
        <div className="arts" role="group" aria-label="Or a drawing">{ARTS.map((a) => <button type="button" key={a} aria-label={a} aria-pressed={!f.image && f.art === a} onClick={() => set({ ...f, art: a, image: null })}><VisionArt art={a} /></button>)}</div>
        <Field label="Caption"><input value={f.caption} onChange={(e) => set({ ...f, caption: e.target.value })} maxLength={50} /></Field>
        {v && <div className="row"><button type="button" className="btn" disabled={i < 1} onClick={() => swap(i - 1)}><Icon name="back" />Move earlier</button><button type="button" className="btn" disabled={i === all.length - 1} onClick={() => swap(i + 1)}>Move later<Icon name="forward" /></button></div>}
        <div className="form-end">{v && <button type="button" className="btn danger" onClick={() => { removeWithUndo('visions', v.id, v.caption || 'Picture'); onClose() }}>Delete</button>}<button className="btn primary">Save</button></div>
      </form>
    </Sheet>
  )
}

/* ---------- notes ---------- */
export function NotesPage() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Note | 'new' | null>(null)
  const all = live(useDb(), 'notes').sort((a, b) => +b.pinned - +a.pinned || b.updatedAt - a.updatedAt)
  const list = all.filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="page">
      <PageHead kicker="Notes" title="Kept for later"><button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus" />New note</button></PageHead>
      {all.length > 0 && <label className="search"><Icon name="search" /><input type="search" aria-label="Search notes" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} /></label>}
      {list.length ? <div className="notes">{list.map((n) => <button key={n.id} className="note" style={{ '--tile': COLORS[n.color].tile } as React.CSSProperties} onClick={() => setOpen(n)}>{n.pinned && <Icon name="pin" size={14} />}{n.title && <b>{n.title}</b>}<span>{n.body}</span></button>)}</div>
        : <div className="card">{all.length ? <Empty icon="search" text={`No note mentions “${q}”.`} /> : <Empty icon="note" text="Lists, ideas, things people recommend." action={<button className="btn" onClick={() => setOpen('new')}>Write one</button>} />}</div>}
      {open && <NoteForm n={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </div>
  )
}
function NoteForm({ n, onClose }: { n?: Note; onClose: () => void }) {
  const [f, set] = useState({ title: n?.title ?? '', body: n?.body ?? '', color: n?.color ?? ('indigo' as Note['color']), pinned: n?.pinned ?? false })
  // Closing keeps what was written, so a stray tap outside never loses a note.
  const done = () => {
    const changed = !n || f.title !== n.title || f.body !== n.body || f.color !== n.color || f.pinned !== n.pinned
    if (changed && (f.title.trim() || f.body.trim())) put('notes', { ...f, id: n?.id })
    onClose()
  }
  return (
    <Sheet title={n ? 'Note' : 'New note'} onClose={done} wide>
      <form onSubmit={(e) => { e.preventDefault(); done() }}>
        <Field label="Title"><input value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} maxLength={100} /></Field>
        <Field label="Note"><textarea rows={10} value={f.body} onChange={(e) => set({ ...f, body: e.target.value })} autoFocus={!n} /></Field>
        <Swatches value={f.color} onChange={(color) => set({ ...f, color })} />
        <label className="toggle"><input type="checkbox" checked={f.pinned} onChange={(e) => set({ ...f, pinned: e.target.checked })} />Keep at the top</label>
        <div className="form-end">{n && <button type="button" className="btn danger" onClick={() => { removeWithUndo('notes', n.id, n.title || 'Note'); onClose() }}>Delete</button>}<button className="btn primary">Done</button></div>
      </form>
    </Sheet>
  )
}

/* ---------- weekly reset ---------- */
const STEPS = [
  { id: 'tidy', name: 'Clear one surface' }, { id: 'inbox', name: 'Empty the inbox' }, { id: 'plan', name: "Look at next week's calendar" },
  { id: 'meals', name: 'Think through meals' }, { id: 'money', name: 'Check in on money' }, { id: 'rest', name: 'Plan one thing just for rest' },
]
export function ResetPage({ day }: { day: Day }) {
  const s = useDb()
  const first = startOfWeek(day, settingsOf(s).weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i))
  const raw = s.resets[first]
  const r = raw && !raw.deleted ? raw : ({ checks: [], well: '', release: '', intention: '', doneOn: null } as unknown as Reset)
  const save = (p: Partial<Reset>) => put('resets', { ...r, ...p, id: first, deleted: false })
  const scores = days.filter((d) => d <= day).map((d) => dayScore(s, d) ?? 0)
  const habits = activeHabits(s)
  const best = [...habits].sort((a, b) => streak(s, b, day) - streak(s, a, day))[0]
  const blooms = habits.reduce((n, h) => n + (h.freq === 'weekly' ? +isDone(s, h, day) : days.filter((d) => d <= day && isDone(s, h, d)).length), 0)
  const loose = live(s, 'tasks').filter((t) => !t.doneOn && dateOf(t) && dateOf(t)! <= day)
  const finished = live(s, 'tasks').filter((t) => t.doneOn && t.doneOn >= first && t.doneOn <= day).length
  const past = s.resets[addDays(first, -7)]
  const next = addDays(first, 7)
  const carry = () => {
    const was = loose.map((t) => [t.id, t.day] as const)
    // Deadlines stay where they are: moving the plan doesn't move them.
    loose.forEach((t) => put('tasks', { id: t.id, day: next }))
    toast(`Moved ${loose.length} to ${fmtShort(next)}`, () => was.forEach(([id, d]) => put('tasks', { id, day: d })))
  }
  return (
    <div className="page">
      <PageHead kicker="Weekly reset" title="Close the week gently" sub={`${fmtShort(first)} to ${fmtShort(days[6])}`} />
      <div className="figures card"><div><small>Blooms this week</small><b>{blooms}</b></div><div><small>Tasks finished</small><b>{finished}</b></div><div><small>Average day</small><b>{Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100)}%</b></div><div><small>Longest run</small><b className="words">{best && streak(s, best, day) ? `${best.name}, ${streak(s, best, day)}` : 'Not yet'}</b></div></div>
      {past?.intention && !past.deleted && <blockquote className="card"><small>Last week you wanted</small>{past.intention}</blockquote>}
      <div className="split even">
        <div className="stack">
          <Card title="A slow checklist"><ul className="task-list">{STEPS.map((x) => { const on = r.checks.includes(x.id); return <li key={x.id} className={on ? 'task done' : 'task'}><button className="check" role="checkbox" aria-checked={on} aria-label={x.name} onClick={() => save({ checks: on ? r.checks.filter((c) => c !== x.id) : [...r.checks, x.id] })}>{on && <Icon name="check" size={14} />}</button><span className="task-main">{x.name}</span></li> })}</ul></Card>
          <Card title="Loose ends" sub={loose.length ? `${loose.length} not done` : 'Nothing left over'} action={loose.length ? <button className="btn" onClick={carry}>Move to next week</button> : undefined}>{loose.length > 0 && <ul className="plain">{loose.map((t) => <li key={t.id}>{t.title}</li>)}</ul>}</Card>
        </div>
        <Card title="Look back, look ahead">
          <Field label="What went well?"><textarea rows={3} value={r.well} onChange={(e) => save({ well: e.target.value })} /></Field>
          <Field label="What can you let go of?"><textarea rows={3} value={r.release} onChange={(e) => save({ release: e.target.value })} /></Field>
          <Field label="One intention for next week"><input value={r.intention} onChange={(e) => save({ intention: e.target.value })} /></Field>
          <button className="btn primary block" onClick={() => { save({ doneOn: r.doneOn ? null : day }); if (!r.doneOn) toast('Week closed. +30 XP') }}>{r.doneOn ? 'Closed. Reopen this week' : 'Close the week'}</button>
        </Card>
      </div>
    </div>
  )
}

/* ---------- one life area ---------- */
export function AreaPage({ id, day }: { id: AreaId; day: Day }) {
  const s = useDb()
  const a = AREAS.find((x) => x.id === id)!
  const [open, setOpen] = useState<{ habit?: string; goal?: string; task?: string; add?: 'habit' | 'goal' | 'task' } | null>(null)
  const close = () => setOpen(null)
  const habits = activeHabits(s).filter((h) => h.area === id)
  const goals = live(s, 'goals').filter((g) => g.area === id && g.year === +day.slice(0, 4))
  const tasks = live(s, 'tasks').filter((t) => t.area === id && !t.doneOn).sort(byUrgency)
  return (
    <div className="page" style={{ '--area': a.color } as React.CSSProperties}>
      <PageHead kicker="Life area" title={a.name} sub={`${habits.length} ${habits.length === 1 ? 'habit' : 'habits'}, ${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}`} />
      <Card title="Habits"><div className="tiles">{habits.map((h) => <HabitTile key={h.id} h={h} day={day} onMore={() => setOpen({ habit: h.id })} />)}<button className="tile new" onClick={() => setOpen({ add: 'habit' })}><Icon name="sprout" size={22} />Plant one here</button></div></Card>
      <div className="split even">
        <Card title="Goals" action={<IconButton icon="plus" label="Add a goal" onClick={() => setOpen({ add: 'goal' })} />}>{goals.length ? goals.map((g) => <GoalRow key={g.id} g={g} onOpen={() => setOpen({ goal: g.id })} />) : <p className="hint">No goals in this area yet.</p>}</Card>
        <Card title="To do" action={<IconButton icon="plus" label="Add a task" onClick={() => setOpen({ add: 'task' })} />}>{tasks.length ? <ul className="task-list">{tasks.map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => setOpen({ task: t.id })} />)}</ul> : <p className="hint">Tasks you tag with {a.name} show up here.</p>}</Card>
      </div>
      {open?.habit && <HabitDetail id={open.habit} day={day} onClose={close} />}
      {open?.goal && <GoalDetail id={open.goal} day={day} onClose={close} />}
      {open?.task && <TaskForm task={s.tasks[open.task]} onClose={close} />}
      {open?.add === 'task' && <AddTask preset={{ area: id }} onClose={close} />}
      {open?.add === 'habit' && <HabitForm area={id} onClose={close} />}
      {open?.add === 'goal' && <GoalForm area={id} year={+day.slice(0, 4)} onClose={close} />}
    </div>
  )
}
