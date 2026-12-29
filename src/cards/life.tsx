import { useContext, useMemo, useState } from 'react'
import { COLORS, MOODS, areaOf, type Ring as RingId } from '../data/areas'
import { Tree } from '../art/Tree'
import { VisionArt } from '../art/VisionArt'
import { removeWithUndo } from '../data/actions'
import { byUrgency, isForToday, isLate } from '../data/tasks'
import { addDays, daysBetween, fmt, fmtLong, fmtTime, startOfWeek, type Day } from '../data/dates'
import { dayScore, goalProgress, levelName, lifeBalance, overview } from '../data/stats'
import { live, put, settingsOf, useDb } from '../data/store'
import type { Countdown, Goal, Task } from '../data/types'
import { go } from '../ui/hooks'
import { Icon } from '../ui/icons'
import { Card, Empty, Field, IconButton, Ring, Sheet, TileGrip } from '../ui/ui'
import { BookForm, Spine } from '../pages/Library'
import { monthTotals, money } from '../pages/Money'
import { AddTask, TaskForm, TaskRow } from './TaskParts'
import { Swatches } from './HabitSheets'

const More = ({ to, label }: { to: string; label: string }) => <IconButton icon="open" label={label} onClick={() => go(to)} />

export function MoodCard({ day }: { day: Day }) {
  const s = useDb()
  const e = s.entries[day]
  const mood = e && !e.deleted ? e.mood : null
  return (
    <Card title="How do you feel?" className="mood" action={<More to="journal" label="Open journal" />}>
      <div className="moods">{MOODS.map((m, i) => <button key={m.label} aria-pressed={mood === i} onClick={() => setMood(day, mood === i ? null : i, e)}><span aria-hidden="true">{m.emoji}</span>{m.label}</button>)}</div>
    </Card>
  )
}
export function setMood(day: Day, mood: number | null, e?: { id: string }) {
  put('entries', e ? { id: day, mood, deleted: false } : { id: day, mood, energy: null, good: ['', '', ''], text: '' })
}

const D0 = 6 * 60
const D1 = 24 * 60
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

export function TimelineCard({ day, minute }: { day: Day; minute: number }) {
  const s = useDb()
  const [open, setOpen] = useState<Task | null>(null)
  const [add, setAdd] = useState(false)
  const timed = live(s, 'tasks').filter((t) => t.day === day && t.time).sort((a, b) => (a.time! < b.time! ? -1 : 1))
  const x = (m: number) => ((Math.max(D0, Math.min(D1, m)) - D0) / (D1 - D0)) * 100
  // Pins that would sit on top of each other go to the next row.
  const narrow = innerWidth < 720
  const width = narrow ? 38 : innerWidth < 1181 ? 22 : 24
  const rows: number[] = []
  const placed = timed.map((t) => {
    const left = x(toMin(t.time!))
    const flip = left > 100 - width
    const start = flip ? left - width : left
    let row = rows.findIndex((end) => end <= start)
    if (row < 0) row = Math.min(rows.length, 3)
    rows[row] = start + width
    return { t, left, row, flip }
  })
  return (
    <section className="timeline" aria-label="Your day">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30Q18 22 36 29T72 26 100 24V40H0Z" fill="#000" opacity=".16" /><path d="M0 34Q24 28 48 33T100 30V40H0Z" fill="#000" opacity=".2" /></svg>
      <header>{useContext(TileGrip)}<h2>Your day</h2><IconButton icon="plus" label="Add to your day" onClick={() => setAdd(true)} /></header>
      <div className="timeline-track">
        {placed.map(({ t, left, row, flip }) => <button key={t.id} className={t.doneOn ? 'pin done' : 'pin'} style={flip ? { right: `${100 - left}%`, top: row * 30 } : { left: `${left}%`, top: row * 30 }} onClick={() => setOpen(t)}><b>{fmtTime(t.time!)}</b> {t.title}</button>)}
        {minute >= D0 && <i className="now-line" style={{ left: `${x(minute)}%` }} aria-hidden="true" />}
        {!timed.length && <p>Nothing at a set time today. Press + and type something like “lunch 1pm”.</p>}
      </div>
      <div className="hours" aria-hidden="true">{[6, 9, 12, 15, 18, 21].map((h) => <span key={h} style={{ left: `${x(h * 60)}%` }}>{h === 12 ? 'Noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`}</span>)}</div>
      {open && <TaskForm task={open} onClose={() => setOpen(null)} />}
      {add && <AddTask preset={{ day }} onClose={() => setAdd(false)} />}
    </section>
  )
}

export function TasksCard({ day }: { day: Day }) {
  const s = useDb()
  const [open, setOpen] = useState<string | null>(null)
  const [add, setAdd] = useState(false)
  const all = live(s, 'tasks')
  const open_ = all.filter((t) => isForToday(t, day)).sort(byUrgency)
  const done = all.filter((t) => t.doneOn === day)
  const waiting = all.filter((t) => !t.doneOn && !t.day && !t.due).length
  const late = open_.filter((t) => isLate(t, day)).length
  return (
    <Card title="To do" sub={open_.length ? `${open_.length} left${late ? `, ${late} late` : ''}` : done.length ? 'All done' : undefined} className="tasks" action={<div className="acts"><IconButton icon="plus" label="Add a task" onClick={() => setAdd(true)} /><More to="tasks" label="Open tasks" /></div>}>
      {open_.length + done.length ? <ul className="task-list">{[...open_, ...done].map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => setOpen(t.id)} />)}</ul> : <Empty icon="check" text="A clear day." action={<button className="btn" onClick={() => setAdd(true)}>Add a task</button>} />}
      {waiting > 0 && <button className="link" onClick={() => go('tasks')}>{waiting} without a date</button>}
      {open && s.tasks[open] && <TaskForm task={s.tasks[open]} onClose={() => setOpen(null)} />}
      {add && <AddTask preset={{ day }} onClose={() => setAdd(false)} />}
    </Card>
  )
}

export function ShelfCard({ day }: { day: Day }) {
  const s = useDb()
  const [add, setAdd] = useState(false)
  const [purr, setPurr] = useState(0)
  const all = live(s, 'books').filter((b) => b.status !== 'want').sort((a, b) => (b.finishedOn ?? '9').localeCompare(a.finishedOn ?? '9'))
  const year = day.slice(0, 4)
  const n = all.filter((b) => b.finishedOn?.startsWith(year)).length
  const goal = settingsOf(s).booksPerYear
  return (
    <section className="shelf" aria-label="Bookshelf">
      <header>{useContext(TileGrip)}<h2>Bookshelf</h2><div className="acts"><IconButton icon="plus" label="Add a book" onClick={() => setAdd(true)} /><More to="library" label="Open library" /></div></header>
      <div className="shelf-row">
        {all.slice(0, 16).map((b) => <Spine key={b.id} b={b} onClick={() => go('library')} />)}
        {!all.length && <button className="shelf-empty" onClick={() => setAdd(true)}>Put your first book here</button>}
        <svg className="aloe" viewBox="0 0 70 80" aria-hidden="true"><g fill="#6fb884">{[-58, -34, -12, 12, 34, 58].map((r) => <path key={r} d="M35 52C27 34 31 14 35 4 39 14 43 34 35 52Z" transform={`rotate(${r} 35 52)`} />)}</g><path d="M20 50H50L46 78H24Z" fill="#f4ead9" /></svg>
      </div>
      <div className="shelf-row low">
        <div className="frame" title={`${n} of ${goal} books in ${year}`}><Ring value={goal ? n / goal : 0} color="#c4533f" size={50} stroke={4}><b>{n}</b></Ring><small>of {goal} in {year}</small></div>
        <svg className="candle" viewBox="0 0 40 70" aria-hidden="true"><circle cx="20" cy="16" r="19" fill="#ffd98a" opacity=".22" /><path className="flame" d="M20 4C26 14 25 24 20 25 15 24 14 14 20 4Z" fill="#ffc55c" /><rect x="10" y="28" width="20" height="42" rx="3" fill="#fbeedd" /><rect x="10" y="42" width="20" height="12" fill="#d8674f" /></svg>
        <button className="cat" aria-label="Pet the cat" onClick={() => setPurr((p) => p + 1)}>
          <svg viewBox="0 0 80 72" aria-hidden="true"><path d="M62 66C78 62 78 40 68 40" stroke="#2c2a3c" strokeWidth="7" fill="none" strokeLinecap="round" /><path d="M16 70C10 44 20 34 38 34S66 46 62 70Z" fill="#2c2a3c" /><path d="M18 26 16 4 29 13Q38 10 47 13L60 4 58 26C58 40 48 44 38 44S18 40 18 26Z" fill="#35324a" /><g className="eyes"><ellipse cx="30" cy="25" rx="4" ry="4.500" fill="#ffe08a" /><ellipse cx="46" cy="25" rx="4" ry="4.500" fill="#ffe08a" /><ellipse cx="30" cy="25" rx="1.300" ry="3.600" fill="#1c1a28" /><ellipse cx="46" cy="25" rx="1.300" ry="3.600" fill="#1c1a28" /></g></svg>
          {purr > 0 && <span key={purr} className="purr">purr</span>}
        </button>
      </div>
      {add && <BookForm onClose={() => setAdd(false)} />}
    </section>
  )
}

export function ForestCard({ day }: { day: Day }) {
  const o = overview(useDb(), day)
  const [burst, setBurst] = useState(0)
  const { level, into, size } = o.level
  return (
    <Card title="Forest" sub={`Level ${level}, ${size - into} XP until ${levelName(level + 1)}`} className="forest"
      action={<div className="pills"><span title="Days in a row"><Icon name="flame" size={13} />{o.streak.days}</span><span title="Freezes: each covers one missed day"><Icon name="snow" size={13} />{o.streak.freezes}</span></div>}>
      <button className="tree-btn" onClick={() => setBurst((b) => b + 1)} aria-label="Shake the tree"><Tree level={level} burst={burst} /></button>
      <div className="bar"><i style={{ width: `${(into / size) * 100}%` }} /></div>
      <footer><span>{into} of {size} XP</span><span>{o.xpToday} earned today</span></footer>
    </Card>
  )
}

const RINGS: { id: RingId; color: string }[] = [{ id: 'Body', color: '#ff8f8f' }, { id: 'Mind', color: '#9fb0ff' }, { id: 'Life', color: '#7fe0b8' }]
export function BalanceCard({ day }: { day: Day }) {
  const s = useDb()
  const b = useMemo(() => lifeBalance(s, day), [s, day])
  const have = RINGS.filter((r) => b[r.id] != null)
  const avg = have.length ? have.reduce((n, r) => n + b[r.id]!, 0) / have.length : 0
  return (
    <Card title="Life balance" sub="Habits, last 7 days" className="balance">
      <div className="balance-row">
        <div className="rings">{RINGS.map((r, i) => <Ring key={r.id} value={b[r.id] ?? 0} color={r.color} size={132 - i * 32} stroke={12} />)}<b>{Math.round(avg * 100)}%</b></div>
        <ul>{RINGS.map((r) => <li key={r.id}><i style={{ background: r.color }} />{r.id}<b>{b[r.id] == null ? 'None yet' : `${Math.round(b[r.id]! * 100)}%`}</b></li>)}</ul>
      </div>
    </Card>
  )
}

export function ConsistencyCard({ day }: { day: Day }) {
  const s = useDb()
  const ws = settingsOf(s).weekStart
  const weeks = useMemo(() => {
    const first = addDays(startOfWeek(day, ws), -37 * 7)
    return Array.from({ length: 38 }, (_, w) => Array.from({ length: 7 }, (_, d) => { const x = addDays(first, w * 7 + d); return { x, v: x > day ? null : dayScore(s, x) } }))
  }, [s.habits, s.logs, day, ws]) // eslint-disable-line
  return (
    <Card title="Consistency, last 38 weeks" className="consistency">
      <div className="heat" role="img" aria-label="Share of habits done each day over the last 38 weeks">
        {weeks.map((w, i) => <div key={i}>{w.map(({ x, v }) => <i key={x} title={x > day ? '' : `${fmtLong(x)}: ${v == null ? 'nothing planned' : `${Math.round(v * 100)}%`}`} style={x > day ? { opacity: 0 } : v ? { background: `color-mix(in srgb, #93a5fb ${22 + v * 78}%, #23242d)` } : undefined} />)}</div>)}
      </div>
    </Card>
  )
}

export function GoalRow({ g, onOpen }: { g: Goal; onOpen: () => void }) {
  const s = useDb()
  const p = goalProgress(s, g)
  const a = areaOf(g.area)
  const cur = settingsOf(s).currency
  const n = (x: number) => (g.unit === '$' ? money(x, cur, true) : x.toLocaleString())
  return (
    <button className="goal-row" onClick={onOpen}>
      <Ring value={g.achievedOn ? 1 : p.target ? p.value / p.target : 0} color={a.color} size={40}><Icon name={g.achievedOn ? 'check' : g.icon} size={16} /></Ring>
      <span><strong>{g.title}</strong><small>{g.achievedOn ? `Achieved ${fmt(g.achievedOn, { day: 'numeric', month: 'short' })}` : g.metric === 'milestones' || g.metric === 'tasks' ? `${p.value} of ${p.target} ${g.metric}` : `${n(p.value)} / ${n(p.target)}${g.unit === '$' ? '' : ` ${g.unit}`}`}</small></span>
    </button>
  )
}
export function GoalsCard({ day }: { day: Day }) {
  const s = useDb()
  const goals = live(s, 'goals').filter((g) => g.year === +day.slice(0, 4) && !g.achievedOn).slice(0, 4)
  return (
    <Card title="Goals" className="goals" action={<button className="link" onClick={() => go('goals')}>See all</button>}>
      {goals.length ? goals.map((g) => <GoalRow key={g.id} g={g} onOpen={() => go('goals')} />) : <Empty icon="target" text="Where would you like to be by the end of the year?" action={<button className="btn" onClick={() => go('goals')}>Set a goal</button>} />}
    </Card>
  )
}

export function VisionCard() {
  const v = live(useDb(), 'visions').sort((a, b) => a.order - b.order).slice(0, 3)
  return (
    <Card title="Vision board" className="vision" action={<More to="vision" label="Open vision board" />}>
      {v.length ? <button className="polaroids" onClick={() => go('vision')} aria-label="Open vision board">{v.map((x) => <figure key={x.id}>{x.image ? <img src={x.image} alt="" /> : <VisionArt art={x.art ?? 'sunset'} />}<figcaption>{x.caption}</figcaption></figure>)}</button>
        : <Empty icon="image" text="Pictures of the life you're heading for." action={<button className="btn" onClick={() => go('vision')}>Start a board</button>} />}
    </Card>
  )
}

export function MoneyCard({ day }: { day: Day }) {
  const s = useDb()
  const cur = settingsOf(s).currency
  const t = monthTotals(s, day.slice(0, 7))
  const budget = live(s, 'budgets').reduce((n, b) => n + b.limit, 0)
  const top = [...t.byCategory].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return (
    <Card title="Money" sub={fmt(day, { month: 'long' })} className="money" action={<More to="money" label="Open money" />}>
      <p className="big">{money(t.spent, cur)}<small> spent</small></p>
      {budget > 0 && <p className="hint">{money(budget, cur, true)} budgeted across {live(s, 'budgets').filter((b) => b.limit > 0).length} categories</p>}
      <ul className="cats">{top.map(([c, n]) => <li key={c}><span>{c}</span><b>{money(n, cur)}</b><i><em style={{ width: `${(n / top[0][1]) * 100}%` }} /></i></li>)}</ul>
      {!top.length && <p className="hint">Nothing spent yet this month.</p>}
    </Card>
  )
}

export function CountdownCard({ day }: { day: Day }) {
  const s = useDb()
  const [open, setOpen] = useState<Countdown | 'new' | null>(null)
  const next = live(s, 'countdowns').filter((c) => c.day >= day).sort((a, b) => a.day.localeCompare(b.day))
  const c = next[0]
  const n = c ? daysBetween(day, c.day) : 0
  return (
    <section className="card countdown" aria-label="Countdown" style={{ '--tile': c ? COLORS[c.color].petal : '#ffb08a' } as React.CSSProperties}>
      <header>{useContext(TileGrip)}<div><h2>{c ? c.title : 'Countdown'}</h2>{c && <p>{fmt(c.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>}</div><IconButton icon="plus" label="Add a countdown" onClick={() => setOpen('new')} /></header>
      {c ? <button className="count" onClick={() => setOpen(c)} aria-label={`Edit ${c.title}`}><b>{n || 'Today'}</b>{n > 0 && <span>{n === 1 ? 'day to go' : 'days to go'}</span>}</button> : <button className="count" onClick={() => setOpen('new')}><span>Something to look forward to</span></button>}
      {next.length > 1 && <ul>{next.slice(1, 4).map((x) => <li key={x.id}><button onClick={() => setOpen(x)}>{x.title}<b>{daysBetween(day, x.day)}d</b></button></li>)}</ul>}
      {open && <CountdownForm c={open === 'new' ? undefined : open} day={day} onClose={() => setOpen(null)} />}
    </section>
  )
}
function CountdownForm({ c, day, onClose }: { c?: Countdown; day: Day; onClose: () => void }) {
  const [f, set] = useState({ title: c?.title ?? '', day: c?.day ?? addDays(day, 30), color: c?.color ?? ('coral' as Countdown['color']) })
  return (
    <Sheet title={c ? 'Edit countdown' : 'New countdown'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (f.title.trim() && f.day) { put('countdowns', { ...f, id: c?.id, title: f.title.trim() }); onClose() } }}>
        <Field label="What's coming?"><input value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} placeholder="Lisbon trip" required maxLength={60} autoFocus={!c} /></Field>
        <Field label="Date"><input type="date" value={f.day} required onChange={(e) => set({ ...f, day: e.target.value })} /></Field>
        <div className="field"><span>Color</span><Swatches value={f.color} onChange={(color) => set({ ...f, color })} /></div>
        <div className="form-end">{c && <button type="button" className="btn danger" onClick={() => { removeWithUndo('countdowns', c.id, c.title); onClose() }}>Delete</button>}<button className="btn primary">Save</button></div>
      </form>
    </Sheet>
  )
}
