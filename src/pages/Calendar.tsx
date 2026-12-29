import { useState } from 'react'
import { addDays, addMonths, fmt, fmtLong, fmtMonth, fmtRange, startOfWeek, type Day } from '../data/dates'
import { dayScore } from '../data/stats'
import { live, settingsOf, useDb } from '../data/store'
import { upcoming } from '../data/repeat'
import type { Task } from '../data/types'
import { AddTask, TaskForm, TaskRow } from '../cards/TaskParts'
import { HourGrid } from '../cards/HourGrid'
import { Icon } from '../ui/icons'
import { useNow } from '../ui/hooks'
import { Card, Choice, IconButton, PageHead } from '../ui/ui'

type View = 'day' | 'three' | 'week' | 'month'
const VIEWS: { id: View; name: string }[] = [{ id: 'day', name: 'Day' }, { id: 'three', name: '3 days' }, { id: 'week', name: 'Week' }, { id: 'month', name: 'Month' }]
const LENGTH = { day: 1, three: 3, week: 7 }
/** Kept per device: a phone and a computer suit different views. */
const KEY = 'planner.calendar'
const readView = (): View => { try { const v = localStorage.getItem(KEY); return VIEWS.find((x) => x.id === v)?.id ?? 'month' } catch { return 'month' } }

export function CalendarPage({ day: now }: { day: Day }) {
  const s = useDb()
  const ws = settingsOf(s).weekStart
  const [month, setMonth] = useState(now.slice(0, 7))
  const [day, setDay] = useState(now)
  const [open, setOpen] = useState<string | 'new' | null>(null)
  const [slot, setSlot] = useState<{ day: Day; time: string } | null>(null)
  const [view, setView] = useState(readView)
  const { minute } = useNow()
  const show = (v: View) => { setView(v); setMonth(day.slice(0, 7)); try { localStorage.setItem(KEY, v) } catch { /* only a preference */ } }
  const from = view === 'week' ? startOfWeek(day, ws) : day
  const days = view === 'month' ? [] : Array.from({ length: LENGTH[view] }, (_, i) => addDays(from, i))
  const first = startOfWeek(`${month}-01`, ws)
  const last = addDays(`${addMonths(month, 1)}-01`, -1)
  const cells: Day[] = []
  for (let d = first; d <= last || cells.length % 7; d = addDays(d, 1)) cells.push(d)
  const tasks = live(s, 'tasks')
  const trips = live(s, 'countdowns')
  const on = (d: Day) => tasks.filter((t) => t.day === d || t.due === d).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  // Repeats that haven't come round yet, shown faintly.
  const ahead = new Map<Day, Task[]>()
  for (const t of tasks) if (t.repeat && !t.doneOn) for (const d of upcoming(t, days.at(-1) ?? cells.at(-1)!)) ahead.set(d, [...(ahead.get(d) ?? []), t])
  const pick = (d: Day) => { setDay(d); setMonth(d.slice(0, 7)) }
  const agenda = on(day)
  const later = ahead.get(day) ?? []
  const someday = tasks.filter((t) => !t.day && !t.due && !t.doneOn).sort((a, b) => b.priority - a.priority || a.order - b.order)
  const unit = view === 'three' ? '3 days' : view
  const move = (n: number) => (view === 'month' ? setMonth(addMonths(month, n)) : pick(addDays(day, n * LENGTH[view])))
  const title = view === 'month' ? fmtMonth(month) : view === 'day' ? fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }) : fmtRange(days[0], days.at(-1)!)
  return (
    <div className="page calendar">
      <PageHead kicker="Calendar" title={title}>
        <Choice label="View" value={view} onChange={show} options={VIEWS} />
        <div className="cal-move">
          <IconButton icon="left" label={`Previous ${unit}`} onClick={() => move(-1)} />
          <button className="btn" onClick={() => pick(now)}>Today</button>
          <IconButton icon="right" label={`Next ${unit}`} onClick={() => move(1)} />
        </div>
      </PageHead>
      <div className={view === 'month' || view === 'day' ? 'split' : 'stack'}>
        {view !== 'month' ? <HourGrid key={view} days={days} now={now} minute={minute} on={on} ahead={(d) => ahead.get(d) ?? []} trips={trips} onOpen={setOpen} onAdd={(d, time) => { setDay(d); setSlot({ day: d, time }) }} onDay={(d) => { pick(d); if (view !== 'day') show('day') }} /> : <div className="card month">
          <div className="week-head">{cells.slice(0, 7).map((d) => <span key={d}>{fmt(d, { weekday: 'short' })}</span>)}</div>
          <div className="month-grid">
            {cells.map((d) => {
              const list = on(d)
              const soon = ahead.get(d) ?? []
              const names = [...list.map((t) => ({ t, c: t.doneOn ? 'done' : t.due === d && t.day !== d ? 'due' : '' })), ...soon.map((t) => ({ t, c: 'soon' }))]
              const score = d <= now ? dayScore(s, d) : null
              const trip = trips.find((t) => t.day === d)
              return (
                <button key={d} className={`${d.startsWith(month) ? '' : 'other'} ${d === now ? 'now' : ''}`} aria-pressed={d === day} onClick={() => pick(d)}
                  aria-label={`${fmtLong(d)}${list.length ? `, ${list.length} ${list.length === 1 ? 'task' : 'tasks'}` : ''}${trip ? `, ${trip.title}` : ''}`}>
                  <b>{+d.slice(8)}</b>
                  {score ? <i className="score" style={{ opacity: 0.25 + score * 0.75, transform: `scale(${0.5 + score * 0.5})` }} /> : null}
                  <span className="chips">{trip && <em className="trip">{trip.title}</em>}{names.slice(0, trip ? 1 : 2).map(({ t, c }) => <em key={t.id} className={c}>{t.title}</em>)}{names.length > (trip ? 1 : 2) && <em className="plus">+{names.length - (trip ? 1 : 2)}</em>}</span>
                  {(names.length > 0 || trip) && <span className="dots-row">{names.slice(0, 3).map(({ t, c }) => <u key={t.id} className={c} />)}{trip && <u className="trip" />}</span>}
                </button>
              )
            })}
          </div>
        </div>}
        <div className="stack">
          {(view === 'month' || view === 'day') && <Card title={fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })} sub={agenda.length + later.length ? undefined : 'Nothing planned'} action={<IconButton icon="plus" label="Add a task on this day" onClick={() => setOpen('new')} />}>
            {agenda.length > 0 && <ul className="task-list">{agenda.map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => setOpen(t.id)} />)}</ul>}
            {later.length > 0 && <ul className="ahead">{later.map((t) => <li key={t.id}><button onClick={() => setOpen(t.id)}><Icon name="repeat" size={15} />{t.title}<small>Repeats</small></button></li>)}</ul>}
          </Card>}
          <Card title="Someday" sub={someday.length ? 'No day yet' : 'Tasks without a day wait here'}>
            {someday.length > 0 && <ul className="task-list">{someday.map((t) => <TaskRow key={t.id} t={t} now={now} onOpen={() => setOpen(t.id)} />)}</ul>}
          </Card>
        </div>
      </div>
      {slot && <AddTask preset={slot} onClose={() => setSlot(null)} />}
      {open === 'new' ? <AddTask preset={{ day }} onClose={() => setOpen(null)} /> : open && s.tasks[open] && <TaskForm task={s.tasks[open]} onClose={() => setOpen(null)} />}
    </div>
  )
}
