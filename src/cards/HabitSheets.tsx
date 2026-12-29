import { useState } from 'react'
import { AREAS, COLORS, COLOR_IDS, FLOWERS } from '../data/areas'
import { Flower } from '../art/Flower'
import { habitStatus, removeWithUndo, setValue, startTimer, stepOf } from '../data/actions'
import { addDays, fmt, relDay, type Day } from '../data/dates'
import { isPlanned, streak, valueOn } from '../data/stats'
import { getState, live, put, useDb } from '../data/store'
import type { AreaId, Habit } from '../data/types'
import { HABIT_ICONS, Icon } from '../ui/icons'
import { Choice, Field, IconButton, NumberInput, Sheet } from '../ui/ui'

export function HabitDetail({ id, day: first, onClose }: { id: string; day: Day; onClose: () => void }) {
  const s = useDb()
  const [day, setDay] = useState(first)
  const [edit, setEdit] = useState(false)
  const h = s.habits[id]
  if (!h || h.deleted) return null
  if (edit) return <HabitForm habit={h} onClose={() => setEdit(false)} onGone={onClose} />
  const v = valueOn(s, h, day)
  const step = h.unit === 'hours' ? 0.5 : stepOf(h)
  const c = COLORS[h.color]
  const past = Array.from({ length: 35 }, (_, i) => addDays(first, i - 34))
  const n = streak(s, h, first)
  return (
    <Sheet title={h.name} onClose={onClose}>
      <div className="habit-top" style={{ '--tile': c.tile, '--petal': c.petal } as React.CSSProperties}>
        <Flower kind={h.flower} color={c.petal} progress={Math.min(1, v / h.target)} />
        <div>
          <small>{relDay(day, first)}</small>
          <strong>{habitStatus(h, day)}</strong>
          <span>{n ? `${n} ${h.freq === 'weekly' ? (n === 1 ? 'week' : 'weeks') : n === 1 ? 'day' : 'days'} in a row` : 'A fresh start'}</span>
        </div>
      </div>
      {h.kind === 'check' ? (
        <button className="btn primary block" onClick={() => setValue(h, day, v ? 0 : 1)}>{v ? 'Mark as not done' : 'Mark as done'}</button>
      ) : (
        <div className="stepper">
          <IconButton icon="minus" label={`Less by ${step}`} onClick={() => setValue(h, day, v - step)} />
          <label><NumberInput value={v} onChange={(x) => setValue(h, day, x)} id="habit-value" /><span>{h.unit}</span></label>
          <IconButton icon="plus" label={`More by ${step}`} onClick={() => setValue(h, day, v + step)} />
        </div>
      )}
      {h.kind === 'minutes' && day === first && <button className="btn block" onClick={() => { startTimer(h); onClose() }}><Icon name="play" />Start a timer</button>}
      <h3>Last five weeks</h3>
      <p className="hint">Tap a day to fill in something you missed.</p>
      <div className="days35">
        {past.map((d) => {
          const share = Math.min(1, valueOn(s, h, d) / h.target)
          return <button key={d} aria-pressed={d === day} aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${share >= 1 ? 'done' : share ? 'part done' : isPlanned(h, d) ? 'not done' : 'not planned'}`}
            style={{ background: share ? `color-mix(in srgb, ${c.petal} ${20 + share * 75}%, transparent)` : undefined, color: share > 0.6 ? '#15161c' : undefined }} onClick={() => setDay(d)}>{+d.slice(8)}</button>
        })}
      </div>
      <button className="btn block" onClick={() => setEdit(true)}><Icon name="pen" />Edit habit</button>
    </Sheet>
  )
}

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const WEEK_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function HabitForm({ habit, area, onClose, onGone }: { habit?: Habit; area?: AreaId; onClose: () => void; onGone?: () => void }) {
  const [f, set] = useState(() => habit ?? {
    name: '', icon: 'sprout', color: COLOR_IDS[live(getState(), 'habits').length % COLOR_IDS.length], flower: FLOWERS[live(getState(), 'habits').length % FLOWERS.length],
    area: area ?? ('health' as AreaId), kind: 'check' as const, target: 1, unit: '', freq: 'daily' as const, days: [] as number[], order: Date.now(),
  } as Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>)
  const up = (p: Partial<Habit>) => set((x) => ({ ...x, ...p }))
  const save = () => {
    put('habits', { ...f, id: habit?.id, name: f.name.trim(), unit: f.kind === 'minutes' ? 'min' : f.kind === 'check' ? '' : f.unit.trim() || 'times', target: f.kind === 'check' ? 1 : f.target || 1 })
    onClose()
  }
  return (
    <Sheet title={habit ? 'Edit habit' : 'Plant a habit'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) save() }}>
        <div className="habit-preview" style={{ '--tile': COLORS[f.color].tile } as React.CSSProperties}><Flower kind={f.flower} color={COLORS[f.color].petal} progress={1} /></div>
        <Field label="Name"><input value={f.name} onChange={(e) => up({ name: e.target.value })} placeholder="Stretch for five minutes" maxLength={60} required autoFocus={!habit} /></Field>
        <div className="field"><span>How it's counted</span><Choice label="How it's counted" value={f.kind} onChange={(kind) => up({ kind, target: kind === 'check' ? 1 : kind === 'minutes' ? 20 : 5 })} options={[{ id: 'check', name: 'Done or not' }, { id: 'count', name: 'A number' }, { id: 'minutes', name: 'Minutes' }]} /></div>
        {f.kind !== 'check' && <div className="row"><Field label="Target"><NumberInput value={f.target} min={0.5} onChange={(target) => up({ target })} /></Field>{f.kind === 'count' && <Field label="Unit"><input value={f.unit} onChange={(e) => up({ unit: e.target.value })} placeholder="pages" maxLength={16} /></Field>}</div>}
        <div className="field"><span>How often</span><Choice label="How often" value={f.freq} onChange={(freq) => up({ freq, days: [] })} options={[{ id: 'daily', name: 'On days' }, { id: 'weekly', name: 'Once a week' }]} /></div>
        {f.freq === 'daily' && <div className="weekdays" role="group" aria-label="Days">{WEEK.map((d, i) => {
          const on = !f.days.length || f.days.includes(i)
          return <button type="button" key={i} aria-pressed={on} aria-label={WEEK_LONG[i]} onClick={() => {
            const cur = f.days.length ? f.days : [0, 1, 2, 3, 4, 5, 6]
            const next = on ? cur.filter((x) => x !== i) : [...cur, i]
            if (next.length) up({ days: next.length === 7 ? [] : next })
          }}>{d}</button>
        })}</div>}
        <Field label="Life area"><select value={f.area} onChange={(e) => up({ area: e.target.value as AreaId })}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <div className="field"><span>Flower</span><div className="flowers">{FLOWERS.map((k) => <button type="button" key={k} aria-label={k} aria-pressed={f.flower === k} onClick={() => up({ flower: k })}><Flower kind={k} color={COLORS[f.color].petal} progress={1} /></button>)}</div></div>
        <div className="field"><span>Color</span><Swatches value={f.color} onChange={(color) => up({ color })} /></div>
        <div className="field"><span>Icon</span><div className="icon-grid">{HABIT_ICONS.map((k) => <button type="button" key={k} aria-label={k} aria-pressed={f.icon === k} onClick={() => up({ icon: k })}><Icon name={k} /></button>)}</div></div>
        <div className="form-end">
          {habit && <button type="button" className="btn danger" onClick={() => { removeWithUndo('habits', habit.id, habit.name); (onGone ?? onClose)() }}>Delete</button>}
          {habit && <button type="button" className="btn" onClick={() => { put('habits', { id: habit.id, archived: !habit.archived }); (onGone ?? onClose)() }}>{habit.archived ? 'Bring back' : 'Rest it'}</button>}
          <button className="btn primary" disabled={!f.name.trim()}>{habit ? 'Save' : 'Plant it'}</button>
        </div>
      </form>
    </Sheet>
  )
}

export function Swatches({ value, onChange }: { value: string; onChange: (c: Habit['color']) => void }) {
  return <div className="swatches">{COLOR_IDS.map((k) => <button type="button" key={k} aria-label={k} aria-pressed={k === value} style={{ background: COLORS[k].petal }} onClick={() => onChange(k)} />)}</div>
}
