import { useState } from 'react'
import { MOODS } from '../data/areas'
import { addDays, addMonths, fmt, fmtLong, fmtMonth, relDay, startOfWeek, type Day } from '../data/dates'
import { entryHasContent } from '../data/stats'
import { live, put, settingsOf, useDb } from '../data/store'
import type { Entry } from '../data/types'
import { setMood } from '../cards/life'
import { Icon } from '../ui/icons'
import { Card, IconButton, PageHead } from '../ui/ui'

const PROMPTS = ['Something that went right…', 'Someone you appreciate…', 'Something you did well…']

export function JournalPage({ day: now }: { day: Day }) {
  const s = useDb()
  const [day, setDay] = useState(now)
  const [month, setMonth] = useState(now.slice(0, 7))
  const raw = s.entries[day]
  const e: Pick<Entry, 'mood' | 'energy' | 'good' | 'text'> = raw && !raw.deleted ? raw : { mood: null, energy: null, good: ['', '', ''], text: '' }
  const save = (p: Partial<Entry>) => put('entries', { ...e, ...p, id: day, deleted: false })
  const all = live(s, 'entries').filter(entryHasContent).sort((a, b) => b.id.localeCompare(a.id))
  const pick = (d: Day) => { setDay(d); setMonth(d.slice(0, 7)); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }) }
  const first = startOfWeek(`${month}-01`, settingsOf(s).weekStart)
  const last = addDays(`${addMonths(month, 1)}-01`, -1)
  const cells: Day[] = []
  for (let d = first; d <= last || cells.length % 7; d = addDays(d, 1)) cells.push(d)
  return (
    <div className="page">
      <PageHead kicker="Journal" title="How are you, really?" sub={`${all.length} ${all.length === 1 ? 'entry' : 'entries'} so far. Two minutes a day is plenty.`} />
      <div className="split">
        <section className="card entry">
          <header><div><small>{relDay(day, now)}</small><h2>{fmtLong(day)}</h2></div><div className="acts"><IconButton icon="left" label="Previous day" onClick={() => pick(addDays(day, -1))} />{day < now && <IconButton icon="right" label="Next day" onClick={() => pick(addDays(day, 1))} />}</div></header>
          <h3>How are you feeling?</h3>
          <div className="moods">{MOODS.map((m, i) => <button key={m.label} aria-pressed={e.mood === i} onClick={() => setMood(day, e.mood === i ? null : i, raw)}><span aria-hidden="true">{m.emoji}</span>{m.label}</button>)}</div>
          <h3><label htmlFor="energy">Energy</label><small>{e.energy == null ? "How's your energy?" : `${e.energy}%`}</small></h3>
          <input id="energy" type="range" min="0" max="100" step="5" value={e.energy ?? 50} className={e.energy == null ? 'unset' : ''} style={{ '--v': `${e.energy ?? 50}%` } as React.CSSProperties} onChange={(x) => save({ energy: +x.target.value })} />
          <h3><Icon name="heart" size={15} />Three good things</h3>
          <ol className="good">{PROMPTS.map((p, i) => <li key={i}><input aria-label={`Good thing ${i + 1}`} placeholder={p} value={e.good[i]} onChange={(x) => { const good = [...e.good] as Entry['good']; good[i] = x.target.value; save({ good }) }} /></li>)}</ol>
          <h3><Icon name="pen" size={15} /><label htmlFor="mind">On your mind</label></h3>
          <textarea id="mind" rows={7} placeholder="Write freely. It stays on this device." value={e.text} onChange={(x) => save({ text: x.target.value })} />
        </section>
        <div className="stack">
          <Card title="Mood" sub={fmtMonth(month)} action={<div className="acts"><IconButton icon="left" label="Previous month" onClick={() => setMonth(addMonths(month, -1))} /><IconButton icon="right" label="Next month" onClick={() => setMonth(addMonths(month, 1))} /></div>}>
            <div className="mood-month">{cells.map((d) => {
              const m = s.entries[d]?.deleted ? null : s.entries[d]?.mood
              return <button key={d} disabled={d > now} aria-pressed={d === day} className={d.startsWith(month) ? '' : 'other'} aria-label={`${fmtLong(d)}${m != null ? `, ${MOODS[m].label}` : ''}`} onClick={() => pick(d)}>{m != null ? MOODS[m].emoji : +d.slice(8)}</button>
            })}</div>
          </Card>
          <Card title="Recent">
            {all.length ? <ul className="recent">{all.slice(0, 8).map((x) => <li key={x.id}><button onClick={() => pick(x.id)}><span>{x.mood != null ? MOODS[x.mood].emoji : '·'}</span><div><b>{fmt(x.id, { weekday: 'short', day: 'numeric', month: 'short' })}</b><small>{x.good.find((g) => g.trim()) || x.text || 'Checked in'}</small></div></button></li>)}</ul> : <p className="hint">Your entries will gather here.</p>}
          </Card>
        </div>
      </div>
    </div>
  )
}
