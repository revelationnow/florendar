import { useState } from 'react'
import { AREAS, areaOf } from '../data/areas'
import { removeWithUndo } from '../data/actions'
import type { Day } from '../data/dates'
import { activeHabits, dayOfYearShare, goalProgress } from '../data/stats'
import { live, newId, put, useDb } from '../data/store'
import { byUrgency } from '../data/tasks'
import { AddTask, TaskForm, TaskRow } from '../cards/TaskParts'
import type { AreaId, Goal } from '../data/types'
import { GoalRow } from '../cards/life'
import { HABIT_ICONS, Icon } from '../ui/icons'
import { Choice, Empty, Field, IconButton, NumberInput, PageHead, Ring, Sheet, toast } from '../ui/ui'

export function GoalsPage({ day }: { day: Day }) {
  const s = useDb()
  const now = +day.slice(0, 4)
  const [year, setYear] = useState(now)
  const [open, setOpen] = useState<string | 'new' | null>(null)
  const goals = live(s, 'goals').filter((g) => g.year === year).sort((a, b) => a.createdAt - b.createdAt)
  const done = goals.filter((g) => g.achievedOn).length
  const share = goals.length ? goals.reduce((n, g) => { const p = goalProgress(s, g); return n + (g.achievedOn ? 1 : p.target ? Math.min(1, p.value / p.target) : 0) }, 0) / goals.length : 0
  return (
    <div className="page">
      <PageHead kicker="Goals" title="Where you're headed" sub={`${goals.length - done} active, ${done} achieved`}><button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus" />New goal</button></PageHead>
      <section className="card year-board">
        <header>
          <div>
            <small>The year board</small>
            <div className="year"><IconButton icon="left" label="Previous year" onClick={() => setYear(year - 1)} /><b>{year}</b><IconButton icon="right" label="Next year" onClick={() => setYear(year + 1)} /></div>
            <p>{goals.length ? `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}, ${done} done. One small step at a time.` : 'Nothing here yet.'}</p>
          </div>
          {goals.length > 0 && <div className="year-ring"><Ring value={share} color="#b3baff" size={92} stroke={7}><b>{Math.round(share * 100)}%</b></Ring>{year === now && <small>{Math.round(dayOfYearShare(day) * 100)}% of the year gone</small>}</div>}
        </header>
        {goals.length ? <div className="board">{AREAS.filter((a) => goals.some((g) => g.area === a.id)).map((a) => (
          <div key={a.id}><h3 className="hued" style={{ '--hue': a.color } as React.CSSProperties}><Icon name={a.icon} size={15} />{a.name}</h3>{goals.filter((g) => g.area === a.id).map((g) => <GoalRow key={g.id} g={g} onOpen={() => setOpen(g.id)} />)}</div>
        ))}</div> : <Empty icon="target" text={`What would make ${year} a good year?`} action={<button className="btn" onClick={() => setOpen('new')}>Set a goal</button>} />}
      </section>
      {open === 'new' ? <GoalForm year={year} onClose={() => setOpen(null)} /> : open && <GoalDetail id={open} day={day} onClose={() => setOpen(null)} />}
    </div>
  )
}

export function GoalDetail({ id, day, onClose }: { id: string; day: Day; onClose: () => void }) {
  const s = useDb()
  const [edit, setEdit] = useState(false)
  const [step, setStep] = useState('')
  const [task, setTask] = useState<string | 'new' | null>(null)
  const g = s.goals[id]
  if (!g || g.deleted) return null
  if (edit) return <GoalForm goal={g} year={g.year} onClose={() => setEdit(false)} onGone={onClose} />
  if (task === 'new') return <AddTask preset={{ goalId: id, area: g.area }} onClose={() => setTask(null)} />
  if (task && s.tasks[task]) return <TaskForm task={s.tasks[task]} onClose={() => setTask(null)} />
  const linked = live(s, 'tasks').filter((t) => t.goalId === id).sort((a, b) => +!!a.doneOn - +!!b.doneOn || byUrgency(a, b))
  const p = goalProgress(s, g)
  const setMs = (milestones: Goal['milestones']) => put('goals', { id, milestones })
  const achieve = () => {
    put('goals', { id, achievedOn: g.achievedOn ? null : day })
    if (!g.achievedOn) toast('Goal achieved. +100 XP', () => put('goals', { id, achievedOn: null }))
  }
  return (
    <Sheet title={g.title} onClose={onClose}>
      <div className="goal-top"><Ring value={p.target ? p.value / p.target : 0} color={areaOf(g.area).color} size={96} stroke={8}><Icon name={g.icon} size={30} /></Ring><div><small>{areaOf(g.area).name}, {g.year}</small><strong>{p.value.toLocaleString()} of {p.target.toLocaleString()} {g.metric === 'milestones' || g.metric === 'tasks' ? g.metric : g.unit === '$' ? 'saved' : g.unit}</strong></div></div>
      {g.metric === 'milestones' && <>
        <ul className="task-list">{g.milestones.map((m) => <li key={m.id} className={m.done ? 'task done' : 'task'}><button className="check" role="checkbox" aria-checked={m.done} aria-label={m.title} onClick={() => setMs(g.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)))}>{m.done && <Icon name="check" size={14} />}</button><span className="task-main">{m.title}</span><IconButton icon="close" label={`Remove ${m.title}`} size={14} onClick={() => setMs(g.milestones.filter((x) => x.id !== m.id))} /></li>)}</ul>
        <form className="inline" onSubmit={(e) => { e.preventDefault(); if (step.trim()) { setMs([...g.milestones, { id: newId(), title: step.trim(), done: false }]); setStep('') } }}><input aria-label="New milestone" placeholder="Add a milestone" value={step} onChange={(e) => setStep(e.target.value)} /><button className="btn">Add</button></form>
      </>}
      {g.metric === 'number' && <Field label="Where you are now"><NumberInput value={g.current} onChange={(current) => put('goals', { id, current })} /></Field>}
      {g.metric === 'books' && <p className="hint">Counted from books you finish in the library in {g.year}.</p>}
      {g.metric === 'habit' && <p className="hint">Counted from each time you complete {g.habitId && s.habits[g.habitId]?.name} in {g.year}.</p>}
      <h3><Icon name="tasks" size={16} />Tasks for this goal</h3>
      {linked.length > 0 && <ul className="task-list">{linked.map((t) => <TaskRow key={t.id} t={t} now={day} onOpen={() => setTask(t.id)} />)}</ul>}
      <button className="btn" onClick={() => setTask('new')}><Icon name="plus" />Add a task</button>
      <div className="form-end"><button className="btn" onClick={() => setEdit(true)}>Edit</button><button className="btn primary" onClick={achieve}>{g.achievedOn ? 'Reopen' : 'Mark as achieved'}</button></div>
    </Sheet>
  )
}

export function GoalForm({ goal, year, area, onClose, onGone }: { goal?: Goal; year: number; area?: AreaId; onClose: () => void; onGone?: () => void }) {
  const s = useDb()
  const habits = activeHabits(s)
  const [f, set] = useState(() => goal ?? ({ title: '', year, area: area ?? 'growth', icon: 'target', metric: 'milestones', target: 10, current: 0, unit: '', milestones: [], habitId: null, achievedOn: null } as Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>))
  const [steps, setSteps] = useState('')
  const up = (p: Partial<Goal>) => set((x) => ({ ...x, ...p }))
  const kind = f.metric === 'number' && f.unit === '$' ? 'money' : f.metric
  const save = () => {
    const milestones = goal ? f.milestones : steps.split('\n').map((t) => t.trim()).filter(Boolean).map((title) => ({ id: newId(), title, done: false }))
    put('goals', { ...f, id: goal?.id, title: f.title.trim(), milestones, unit: f.metric === 'books' ? 'books' : f.metric === 'habit' ? 'times' : f.unit })
    onClose()
  }
  return (
    <Sheet title={goal ? 'Edit goal' : `A goal for ${year}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (f.title.trim()) save() }}>
        <Field label="Goal"><input value={f.title} onChange={(e) => up({ title: e.target.value })} placeholder="Run a half marathon" required maxLength={100} autoFocus={!goal} /></Field>
        <div className="field"><span>How you'll measure it</span><Choice label="How you'll measure it" value={kind} onChange={(k) => up(k === 'money' ? { metric: 'number', unit: '$' } : { metric: k, unit: '', habitId: k === 'habit' ? f.habitId ?? habits[0]?.id ?? null : null })}
          options={[{ id: 'milestones', name: 'Milestones' }, { id: 'tasks', name: 'Tasks' }, { id: 'number', name: 'A number' }, { id: 'money', name: 'Money' }, { id: 'books', name: 'Books read' }, ...(habits.length ? [{ id: 'habit' as const, name: 'A habit' }] : [])]} /></div>
        {f.metric === 'milestones' ? !goal && <Field label="Milestones, one per line"><textarea rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'Run 5 km\nRun 10 km'} /></Field>
          : f.metric === 'tasks' ? <p className="hint">Progress is the share of tasks linked to this goal that are done.</p>
          : <div className="row"><Field label="Target"><NumberInput value={f.target} min={1} onChange={(target) => up({ target })} /></Field>{kind === 'number' && <Field label="Unit"><input value={f.unit} onChange={(e) => up({ unit: e.target.value })} placeholder="hours" maxLength={16} /></Field>}{kind === 'habit' && <Field label="Habit"><select value={f.habitId ?? ''} onChange={(e) => up({ habitId: e.target.value })}>{habits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>}</div>}
        <div className="row"><Field label="Life area"><select value={f.area} onChange={(e) => up({ area: e.target.value as AreaId })}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Year"><NumberInput value={f.year} min={2000} step={1} onChange={(y) => up({ year: Math.round(y) })} /></Field></div>
        <div className="field"><span>Icon</span><div className="icon-grid">{HABIT_ICONS.map((k) => <button type="button" key={k} aria-label={k} aria-pressed={f.icon === k} onClick={() => up({ icon: k })}><Icon name={k} /></button>)}</div></div>
        <div className="form-end">{goal && <button type="button" className="btn danger" onClick={() => { removeWithUndo('goals', goal.id, goal.title); (onGone ?? onClose)() }}>Delete</button>}<button className="btn primary" disabled={!f.title.trim()}>Save</button></div>
      </form>
    </Sheet>
  )
}
