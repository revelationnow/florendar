import { useLayoutEffect, useRef } from 'react'
import { COLORS } from '../data/areas'
import { addDays, fmt, fmtLong, fmtTime, timeSpan, type Day } from '../data/dates'
import { layout, part, toTime } from '../data/hours'
import { useDb } from '../data/store'
import type { Countdown, Task } from '../data/types'
import { Icon } from '../ui/icons'

const HOUR = 52
const hourName = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })

interface Shown { t: Task; soon: boolean }
export interface GridProps {
  days: Day[]
  now: Day
  minute: number
  on: (d: Day) => Task[]
  /** Repeats that haven't come round yet. */
  ahead: (d: Day) => Task[]
  trips: Countdown[]
  onOpen: (id: string) => void
  onAdd: (day: Day, time: string) => void
  onDay: (d: Day) => void
}

/** One to seven days side by side against the hours. */
export function HourGrid({ days, now, minute, on, ahead, trips, onOpen, onAdd, onDay }: GridProps) {
  const s = useDb()
  const scroller = useRef<HTMLDivElement>(null)
  // Opens a little before now, or in the morning when today isn't in view.
  const start = useRef(days.includes(now) ? Math.max(0, minute - 90) : 420)
  useLayoutEffect(() => { scroller.current!.scrollTop = (start.current / 60) * HOUR }, [])

  const shown = (d: Day): Shown[] => [...on(d).filter((t) => t.day === d).map((t) => ({ t, soon: false })), ...ahead(d).filter((t) => t.day).map((t) => ({ t, soon: true }))]
  const blocks = (d: Day) => layout([
    ...shown(d).flatMap((x) => { const p = part(x.t); return p ? [{ item: { ...x, late: false }, ...p }] : [] }),
    ...shown(addDays(d, -1)).flatMap((x) => { const p = part(x.t, true); return p ? [{ item: { ...x, late: true }, ...p }] : [] }),
  ])
  const hue = (t: Task) => { const b = t.bucketId ? s.buckets[t.bucketId] : null; return b && !b.deleted ? COLORS[b.color].petal : 'var(--accent)' }
  const allDay = days.map((d) => ({
    d,
    trips: trips.filter((x) => x.day === d),
    tasks: [
      ...on(d).filter((t) => !(t.day === d && t.time)).map((t) => ({ t, c: t.doneOn ? 'done' : t.due === d && t.day !== d ? 'due' : '' })),
      ...ahead(d).filter((t) => !(t.day && t.time)).map((t) => ({ t, c: 'soon' })),
    ],
  }))
  const cols = { gridTemplateColumns: `var(--gutter) repeat(${days.length}, minmax(0, 1fr))` }

  return (
    <div className={`card hourgrid n${days.length}`}>
      <div className="hg-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Hours of the day">
        <div className="hg-top" style={cols}>
          <span />
          {days.map((d) => <button key={d} className={d === now ? 'hg-day now' : 'hg-day'} onClick={() => onDay(d)} aria-label={fmtLong(d)}><small>{fmt(d, { weekday: 'short' })}</small><b>{+d.slice(8)}</b></button>)}
          <span className="hg-label">{allDay.some((x) => x.tasks.length || x.trips.length) && 'Any time'}</span>
          {allDay.map((x) => (
            <div key={x.d} className="hg-any">
              {x.trips.map((c) => <em key={c.id} className="trip">{c.title}</em>)}
              {x.tasks.map(({ t, c }) => <button key={t.id} className={c} onClick={() => onOpen(t.id)} title={c === 'due' ? `${t.title}, due` : t.title}>{c === 'due' && <Icon name="flag" size={12} />}<span>{t.title}</span></button>)}
            </div>
          ))}
        </div>
        <div className="hg-body" style={{ ...cols, height: HOUR * 24, '--hour': `${HOUR}px` } as React.CSSProperties}>
          <div className="hg-hours" aria-hidden="true">{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * HOUR }}>{hourName(i + 1)}</span>)}</div>
          {days.map((d) => (
            <div key={d} data-day={d} className={d === now ? 'hg-col now' : 'hg-col'}
              onClick={(e) => { if (e.target === e.currentTarget) onAdd(d, toTime(Math.min(1410, Math.floor((e.nativeEvent.offsetY / HOUR) * 2) * 30))) }}>
              {blocks(d).map(({ item: { t, soon, late }, from, to, lane, lanes }) => (
                <button key={t.id + late} className={`hg-block${t.doneOn ? ' done' : ''}${soon ? ' soon' : ''}${to - from < 50 ? ' short' : ''}`} onClick={() => onOpen(t.id)}
                  style={{ top: (from / 60) * HOUR + 1, height: ((to - from) / 60) * HOUR - 2, left: `${(lane / lanes) * 100}%`, width: `calc(${100 / lanes}% - 3px)`, '--hue': hue(t) } as React.CSSProperties}
                  aria-label={`${t.title}, ${timeSpan(t.time!, t.minutes)}${t.doneOn ? ', done' : soon ? ', repeats' : ''}`} title={`${t.title}, ${timeSpan(t.time!, t.minutes)}`}>
                  <b>{t.title}</b><span>{late ? 'Since yesterday' : to - from < 50 ? fmtTime(t.time!) : timeSpan(t.time!, t.minutes > 30 ? t.minutes : null)}</span>
                </button>
              ))}
              {d === now && <i className="hg-now" style={{ top: (minute / 60) * HOUR }} aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
