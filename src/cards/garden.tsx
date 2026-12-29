import { useState } from 'react'
import { COLORS } from '../data/areas'
import { MiniBloom, Flower } from '../art/Flower'
import { Scene, sceneFor } from '../art/Scene'
import { habitStatus, startTimer, tapHabit, useTimer } from '../data/actions'
import { fmtLong, type Day } from '../data/dates'
import { habitsOn, habitXp, isDone, overview, streak, valueFor } from '../data/stats'
import { setSettings, settingsOf, useDb } from '../data/store'
import type { Habit, SceneId } from '../data/types'
import { Icon } from '../ui/icons'
import { Card, Empty, IconButton, Ring } from '../ui/ui'
import { HabitDetail, HabitForm } from './HabitSheets'

const SCENES: { id: SceneId; name: string }[] = [
  { id: 'dawn', name: 'Dawn' }, { id: 'day', name: 'Day' }, { id: 'dusk', name: 'Dusk' }, { id: 'night', name: 'Night' },
]

export function Hero({ day, hour }: { day: Day; hour: number }) {
  const s = useDb()
  const set = settingsOf(s)
  const scene = set.scene === 'auto' ? sceneFor(hour) : set.scene
  const habits = habitsOn(s, day)
  const done = habits.filter((h) => isDone(s, h, day)).length
  const o = overview(s, day)
  const hello = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return (
    <section className="hero" aria-label="Today">
      <Scene scene={scene} />
      <div className="bed" aria-hidden="true">
        {habits.map((h, i) => (
          <span key={h.id} className="plant" style={{ left: `${3 + ((i + 0.5) / habits.length) * 92}%`, bottom: `${[9, 3, 12, 6][i % 4]}%` }}>
            <Flower kind={h.flower} color={COLORS[h.color].petal} progress={Math.min(1, valueFor(s, h, day) / h.target)} sway={(i * 1.7) % 5} />
          </span>
        ))}
      </div>
      <div className="hero-text">
        <h1>{hello}{set.name && `, ${set.name}`}</h1>
        <p>{fmtLong(day)}. {habits.length ? `${done} of ${habits.length} in bloom.` : 'Your garden is ready for planting.'}</p>
      </div>
      <div className="hero-side">
        <div className="pills">
          <span><Icon name="flame" size={14} />{o.streak.days} {o.streak.days === 1 ? 'day' : 'days'}</span>
          <span><Icon name="xp" size={14} />{o.xpToday} XP today</span>
        </div>
        <div className="scene-pick" role="group" aria-label="Time of day in the garden">
          {SCENES.map((x) => <button key={x.id} aria-label={x.name} title={set.scene === x.id ? `${x.name} (tap to follow the clock)` : x.name} aria-pressed={scene === x.id}
            onClick={() => setSettings({ scene: set.scene === x.id ? 'auto' : x.id })}><Icon name={x.id === 'day' ? 'sun' : x.id === 'night' ? 'moon' : x.id} size={15} /></button>)}
        </div>
      </div>
    </section>
  )
}

export function HabitTile({ h, day, onMore }: { h: Habit; day: Day; onMore: () => void }) {
  const s = useDb()
  const timer = useTimer()
  const share = Math.min(1, valueFor(s, h, day) / h.target)
  const done = share >= 1
  const n = streak(s, h, day)
  const c = COLORS[h.color]
  const [xp, setXp] = useState(0)
  return (
    <div className={`tile ${done ? 'done' : ''}`} style={{ '--tile': c.tile, '--petal': c.petal, '--share': share } as React.CSSProperties}>
      <span className="fill" aria-hidden="true" />
      <button className="tap" aria-pressed={done} aria-label={`${h.name}, ${habitStatus(h, day)}`} onClick={() => { tapHabit(h, day); if (!done) setXp((x) => x + 1) }} />
      <div className="tile-top">
        <Ring value={share} color={c.petal} size={32} stroke={2.500}><Icon name={done ? 'check' : h.icon} size={15} /></Ring>
        {n > 1 && <span className="streak" title="In a row"><Icon name="flame" size={12} />{n}{h.freq === 'weekly' && 'w'}</span>}
        {h.kind === 'minutes' && !done && timer?.habitId !== h.id && <IconButton icon="play" label={`Start a ${h.name} timer`} size={13} className="play" onClick={() => startTimer(h)} />}
        <IconButton icon="more" label={`${h.name} details`} size={16} className="dots" onClick={onMore} />
      </div>
      <Flower kind={h.flower} color={c.petal} progress={share} />
      <div className="tile-text"><strong>{h.name}</strong><span>{habitStatus(h, day)}</span></div>
      {done && xp > 0 && <em key={xp} className="xp-pop" aria-hidden="true">+{habitXp(h)} XP</em>}
    </div>
  )
}

export function HabitsCard({ day }: { day: Day }) {
  const s = useDb()
  const habits = habitsOn(s, day)
  const [open, setOpen] = useState<string | null>(null)
  const [add, setAdd] = useState(false)
  const done = habits.map((h) => isDone(s, h, day))
  return (
    <Card title="Habits" sub={`${done.filter(Boolean).length} of ${habits.length} done`} className="habits"
      action={<div className="garland-wrap"><div className="garland" aria-hidden="true">{habits.map((h, i) => <span key={h.id}>{done[i] ? <MiniBloom color={COLORS[h.color].petal} /> : <i />}</span>)}</div><IconButton icon="plus" label="Plant a habit" onClick={() => setAdd(true)} /></div>}>
      <div className="tiles">
        {habits.map((h) => <HabitTile key={h.id} h={h} day={day} onMore={() => setOpen(h.id)} />)}
        <button className="tile new" onClick={() => setAdd(true)}><Icon name="sprout" size={22} />{habits.length ? 'Plant another' : 'Plant your first habit'}</button>
      </div>
      {open && <HabitDetail id={open} day={day} onClose={() => setOpen(null)} />}
      {add && <HabitForm onClose={() => setAdd(false)} />}
    </Card>
  )
}

/** Shown on Water and Sleep cards when no habit is linked to them. */
export function LinkHabit({ onAdd, icon, text }: { onAdd: () => void; icon: string; text: string }) {
  return <Empty icon={icon} text={text} action={<button className="btn" onClick={onAdd}>Plant it</button>} />
}
