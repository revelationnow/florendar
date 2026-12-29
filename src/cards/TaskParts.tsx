import { useState } from 'react'
import { AREAS, COLORS, areaOf } from '../data/areas'
import { removeWithUndo } from '../data/actions'
import { fmtMinutes, fmtTime, relDay, timeSpan, today, type Day } from '../data/dates'
import { TASK_DEFAULTS } from '../data/defaults'
import { askPermission } from '../data/notify'
import { parseTask, type Draft } from '../data/parse'
import { repeatText } from '../data/repeat'
import { activeHabits } from '../data/stats'
import { getState, live, newId, put, useDb } from '../data/store'
import { bucketNamed, bucketsOf, completeTask, fromDraft, newTask, PRIORITIES, reopenTask, skipTask, tagsOf, toggleStep, toggleTask } from '../data/tasks'
import type { AreaId, Priority, Repeat, Task } from '../data/types'
import { Icon } from '../ui/icons'
import { Choice, Field, IconButton, NumberInput, Sheet, toast } from '../ui/ui'

const REMIND = [{ id: 0, name: 'At the time' }, { id: 10, name: '10 minutes before' }, { id: 30, name: '30 minutes before' }, { id: 60, name: '1 hour before' }, { id: 1440, name: '1 day before' }]
const remindName = (n: number) => REMIND.find((r) => r.id === n)?.name ?? (n % 1440 === 0 ? `${n / 1440} days before` : `${fmtMinutes(n)} before`)

/** Asks for permission the first time a reminder is set, from the same tap. */
async function allowReminders() {
  const p = await askPermission()
  if (p === 'denied' || p === 'none') toast('Notifications are off here, so reminders only show inside the planner')
}

/* ---------- plain language box ---------- */
const readDraft = (text: string, day?: Day | null): Draft => {
  const d = new Date()
  return parseTask(text, today(), { day, buckets: bucketsOf(getState()).map((b) => b.name), minute: d.getHours() * 60 + d.getMinutes() })
}
function chips(d: Draft): { icon: string; text: string }[] {
  const now = today()
  const known = d.bucket && bucketsOf(getState()).some((b) => b.name === d.bucket)
  return [
    d.day && { icon: 'calendar', text: relDay(d.day, now) + (d.time ? `, ${timeSpan(d.time, d.minutes)}` : '') },
    d.minutes && { icon: 'countdown', text: fmtMinutes(d.minutes) },
    d.due && { icon: 'flag', text: `Due ${relDay(d.due, now).replace(/^T/, 't')}` },
    d.repeat && { icon: 'repeat', text: repeatText(d.repeat) + (d.repeat.until ? ` until ${relDay(d.repeat.until, now)}` : '') },
    d.remind != null && { icon: 'bell', text: remindName(d.remind) },
    d.priority && { icon: 'priority', text: `${PRIORITIES[d.priority].name} priority` },
    d.bucket && { icon: 'bucket', text: known ? d.bucket : `New bucket: ${d.bucket}` },
    ...d.tags.map((t) => ({ icon: 'tag', text: t })),
    d.steps.length && { icon: 'steps', text: `${d.steps.length} subtasks` },
  ].filter(Boolean) as { icon: string; text: string }[]
}

/** `preset` is used where the words don't say otherwise, e.g. the column a task is added in. */
export function TaskComposer({ preset = {}, autoFocus, onDone, onMore }: { preset?: Partial<Task>; autoFocus?: boolean; onDone?: () => void; onMore: (t: Partial<Task>) => void }) {
  const [text, setText] = useState('')
  const read = readDraft(text, preset.day)
  // A slot picked in the calendar counts until the words name another time.
  const slot = !!preset.time && !read.day && !read.due && !read.repeat
  const d: Draft = slot ? { ...read, day: preset.day ?? null, time: preset.time! } : read
  const merged = (): Partial<Task> => {
    const f = fromDraft(d)
    return { ...preset, ...f, day: f.day ?? (f.due ? null : preset.day ?? null), priority: f.priority || (preset.priority ?? 0), bucketId: f.bucketId ?? preset.bucketId ?? null, tags: [...new Set([...(preset.tags ?? []), ...f.tags!])] }
  }
  const add = () => {
    if (!text.trim()) return
    const t = merged()
    newTask(t)
    if (t.remind != null) void allowReminders()
    toast(t.day ? `Added for ${relDay(t.day, today()).replace(/^T/, 't')}` : t.due ? `Added, due ${relDay(t.due, today()).replace(/^T/, 't')}` : 'Added')
    setText('')
    onDone?.()
  }
  const found = text.trim() ? chips(d) : []
  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); add() }}>
      <div className="composer-row">
        <input className="quick-input" aria-label="New task" value={text} onChange={(e) => setText(e.target.value)} autoFocus={autoFocus} enterKeyHint="done" placeholder="Add a task" autoComplete="off" />
        <button className="btn primary" disabled={!text.trim()}>Add</button>
      </div>
      <div className="composer-info" aria-live="polite">
        {text.trim() ? <><b>{d.title}</b>{found.map((c) => <span key={c.icon + c.text} className="chip"><Icon name={c.icon} size={14} />{c.text}</span>)}<button type="button" className="link" onClick={() => { onMore(merged()); setText('') }}>More options</button></>
          : <span className="hint">Try “Attend event tomorrow from 5pm to 9pm” or “Pay rent every month on the 1st !high #bills /Home”</span>}
      </div>
    </form>
  )
}

/** The composer in a sheet, going on to the full form when asked. */
export function AddTask({ preset, onClose }: { preset?: Partial<Task>; onClose: () => void }) {
  const [more, setMore] = useState<Partial<Task> | null>(null)
  if (more) return <TaskForm preset={more} onClose={onClose} />
  return <Sheet title={preset?.day && preset.time ? `New task, ${relDay(preset.day, today()).replace(/^T/, 't')} at ${fmtTime(preset.time)}` : 'New task'} onClose={onClose}><TaskComposer preset={preset} autoFocus onDone={onClose} onMore={setMore} /></Sheet>
}

/* ---------- one task in a list ---------- */
export function TaskCheck({ t }: { t: Task }) {
  return <button className="check" role="checkbox" aria-checked={!!t.doneOn} aria-label={t.title} style={t.priority && !t.doneOn ? { borderColor: PRIORITIES[t.priority].color, background: `${PRIORITIES[t.priority].color}26` } : undefined} onClick={() => toggleTask(t)}>{t.doneOn && <Icon name="check" size={14} />}</button>
}

export function TaskMeta({ t, now, hideBucket }: { t: Task; now: Day; hideBucket?: boolean }) {
  const s = useDb()
  const b = t.bucketId ? s.buckets[t.bucketId] : null
  const goal = t.goalId ? s.goals[t.goalId] : null
  const soon = !t.doneOn && t.due && t.due <= now
  const bits = [
    t.day && (t.day !== now || t.time) && <span key="d" className={!t.doneOn && t.day < now ? 'late' : ''}>{[t.day !== now && relDay(t.day, now), t.time && timeSpan(t.time, t.minutes > 30 ? t.minutes : null)].filter(Boolean).join(', ')}</span>,
    t.due && <span key="u" className={soon ? 'late' : ''}><Icon name="flag" size={13} />{t.due < now && !t.doneOn ? 'Was due' : 'Due'} {relDay(t.due, now).replace(/^([TY])/, (x) => x.toLowerCase())}</span>,
    t.priority === 3 && !t.doneOn && <span key="p" className="hued" style={{ '--hue': PRIORITIES[3].color } as React.CSSProperties}>High</span>,
    t.repeat && <span key="r"><Icon name="repeat" size={13} />{repeatText(t.repeat)}</span>,
    t.remind != null && !t.doneOn && <span key="b" title={remindName(t.remind)}><Icon name="bell" size={13} /><i className="sr">Reminder set</i></span>,
    b && !b.deleted && !hideBucket && <span key="k"><i className="dot" style={{ background: COLORS[b.color].petal }} />{b.name}</span>,
    t.area && <span key="a">{areaOf(t.area).name}</span>,
    goal && !goal.deleted && <span key="g"><Icon name="target" size={13} />{goal.title}</span>,
    ...t.tags.map((x) => <span key={`#${x}`} className="tag">#{x}</span>),
  ].filter(Boolean)
  return bits.length ? <small className="meta">{bits}</small> : null
}

export function TaskRow({ t, now, onOpen }: { t: Task; now: Day; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  const done = t.steps.filter((x) => x.done).length
  return (
    <li className={t.doneOn ? 'task done' : 'task'}>
      <TaskCheck t={t} />
      <button className="task-main" onClick={onOpen}><span>{t.title}</span><TaskMeta t={t} now={now} /></button>
      {t.steps.length > 0 && <button className="steps-btn" aria-expanded={open} aria-label={`Subtasks, ${done} of ${t.steps.length} done`} onClick={() => setOpen(!open)}>{done}/{t.steps.length}<Icon name="chevron" size={15} /></button>}
      {open && <Steps t={t} />}
    </li>
  )
}
export function Steps({ t }: { t: Task }) {
  return <ul className="steps">{t.steps.map((x) => <li key={x.id} className={x.done ? 'task done' : 'task'}><button className="check small" role="checkbox" aria-checked={x.done} aria-label={x.title} onClick={() => toggleStep(t, x.id)}>{x.done && <Icon name="check" size={12} />}</button><span className="task-main">{x.title}</span></li>)}</ul>
}

/* ---------- the full form ---------- */
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const WEEK_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function TaskForm({ task, preset, onClose }: { task?: Task; preset?: Partial<Task>; onClose: () => void }) {
  const s = useDb()
  const [f, set] = useState<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>(() => ({ ...TASK_DEFAULTS, order: Date.now(), ...preset, ...(task ?? {}) }))
  const [step, setStep] = useState('')
  const [tag, setTag] = useState('')
  const [bucket, setBucket] = useState<string | null>(null)
  const up = (p: Partial<Task>) => set((x) => ({ ...x, ...p }))
  const r = f.repeat
  const setRepeat = (p: Partial<Repeat> | null) => up({ repeat: p && { every: 1, unit: 'week', days: [], dom: null, until: null, fromDone: false, ...r, ...p } })
  const addStep = () => { if (step.trim()) { up({ steps: [...f.steps, { id: newId(), title: step.trim(), done: false }] }); setStep('') } }
  const addTag = (raw: string) => { const x = raw.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-'); if (x && !f.tags.includes(x)) up({ tags: [...f.tags, x] }); setTag('') }
  const goals = live(s, 'goals').filter((g) => !g.achievedOn || g.id === f.goalId).sort((a, b) => a.year - b.year)
  const save = () => {
    const now = today()
    // Words still sitting in the small boxes count too.
    const steps = step.trim() ? [...f.steps, { id: newId(), title: step.trim(), done: false }] : f.steps
    const extra = tag.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-')
    const tags = extra && !f.tags.includes(extra) ? [...f.tags, extra] : f.tags
    const day = f.day || ((f.time || f.repeat) && !f.due ? now : null)
    const repeat = f.repeat && { ...f.repeat, dom: f.repeat.unit === 'month' || f.repeat.unit === 'year' ? +(day ?? f.due ?? now).slice(8) : null, days: f.repeat.unit === 'week' ? f.repeat.days : [] }
    put('tasks', { ...f, id: task?.id, title: f.title.trim(), day, time: day ? f.time || null : null, due: f.due || null, repeat, steps, tags, bucketId: bucket?.trim() ? bucketNamed(bucket) : f.bucketId, remind: day || f.due ? f.remind : null })
    if (f.remind != null && task?.remind == null) void allowReminders()
    onClose()
  }
  const status = f.doneOn ? 'done' : f.status
  return (
    <Sheet title={task ? 'Edit task' : 'New task'} onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); if (f.title.trim()) save() }}>
        <Field label="What needs doing?"><input value={f.title} onChange={(e) => up({ title: e.target.value })} required maxLength={200} autoFocus={!task} /></Field>
        {task && <div className="field"><span>Status</span><Choice label="Status" value={status} options={[{ id: 'todo', name: 'To do' }, { id: 'doing', name: 'Doing' }, { id: 'done', name: 'Done' }]}
          onChange={(v) => { if (v === 'done') { if (!task.doneOn) { save(); completeTask(getState().tasks[task.id]) } } else { if (task.doneOn) reopenTask(task); put('tasks', { id: task.id, status: v }); up({ status: v, doneOn: null, credit: 0 }) } }} /></div>}
        <div className="field"><span>Priority</span><Choice label="Priority" value={f.priority as number} onChange={(p) => up({ priority: p as Priority })} options={PRIORITIES.map((p) => ({ id: p.id as number, name: <><i className="dot" style={{ background: p.color }} />{p.name}</> }))} /></div>

        <h3><Icon name="steps" size={16} />Subtasks</h3>
        {f.steps.length > 0 && <ul className="task-list edit-steps">{f.steps.map((x) => <li key={x.id} className={x.done ? 'task done' : 'task'}>
          <button type="button" className="check small" role="checkbox" aria-checked={x.done} aria-label={x.title} onClick={() => up({ steps: f.steps.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) })}>{x.done && <Icon name="check" size={12} />}</button>
          <input aria-label="Subtask" value={x.title} onChange={(e) => up({ steps: f.steps.map((y) => (y.id === x.id ? { ...y, title: e.target.value } : y)) })} />
          <IconButton icon="close" label={`Remove ${x.title}`} size={15} onClick={() => up({ steps: f.steps.filter((y) => y.id !== x.id) })} /></li>)}</ul>}
        <div className="inline"><input aria-label="New subtask" placeholder="Add a subtask" value={step} onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep() } }} /><button type="button" className="btn" onClick={addStep} disabled={!step.trim()}>Add</button></div>

        <h3><Icon name="calendar" size={16} />When</h3>
        <div className="row">
          <Field label="Planned for"><input type="date" value={f.day ?? ''} onChange={(e) => up({ day: e.target.value || null })} /></Field>
          <Field label="Time"><input type="time" value={f.time ?? ''} onChange={(e) => up({ time: e.target.value || null })} /></Field>
          <Field label="Minutes"><NumberInput value={f.minutes} step={5} onChange={(minutes) => up({ minutes: Math.round(minutes) })} /></Field>
        </div>
        <div className="row mt">
          <Field label="Deadline"><input type="date" value={f.due ?? ''} onChange={(e) => up({ due: e.target.value || null })} /></Field>
          <Field label="Reminder"><select value={f.remind ?? ''} onChange={(e) => up({ remind: e.target.value === '' ? null : +e.target.value })}><option value="">None</option>{f.remind != null && !REMIND.some((x) => x.id === f.remind) && <option value={f.remind}>{remindName(f.remind)}</option>}{REMIND.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Repeats"><select value={r ? r.unit : ''} onChange={(e) => setRepeat(e.target.value ? { unit: e.target.value as Repeat['unit'] } : null)}><option value="">Never</option><option value="day">By day</option><option value="week">By week</option><option value="month">By month</option><option value="year">By year</option></select></Field>
        </div>
        {f.remind != null && !f.day && !f.due && <p className="hint">Set a day or deadline for the reminder to work from.</p>}
        {r && <div className="repeat-box">
          <div className="row"><Field label={`Every how many ${r.unit}s`}><NumberInput value={r.every} min={1} step={1} onChange={(every) => setRepeat({ every: Math.round(every) })} /></Field><Field label="Until (optional)"><input type="date" value={r.until ?? ''} onChange={(e) => setRepeat({ until: e.target.value || null })} /></Field></div>
          {r.unit === 'week' && <div className="weekdays mt" role="group" aria-label="Repeat on">{WEEK.map((d, i) => <button type="button" key={i} aria-label={WEEK_LONG[i]} aria-pressed={r.days.includes(i)} onClick={() => setRepeat({ days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i] })}>{d}</button>)}</div>}
          <label className="toggle"><input type="checkbox" checked={r.fromDone} onChange={(e) => setRepeat({ fromDone: e.target.checked })} />Count from the day I finish it</label>
        </div>}

        <h3><Icon name="bucket" size={16} />Where it belongs</h3>
        <div className="row">
          <Field label="Bucket">{bucket == null
            ? <select value={f.bucketId ?? ''} onChange={(e) => (e.target.value === '+' ? setBucket('') : up({ bucketId: e.target.value || null }))}><option value="">Inbox</option>{bucketsOf(s).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="+">New bucket…</option></select>
            : <input value={bucket} autoFocus placeholder="Bucket name" maxLength={40} onChange={(e) => setBucket(e.target.value)} />}</Field>
          <Field label="Life area"><select value={f.area ?? ''} onChange={(e) => up({ area: (e.target.value || null) as AreaId | null })}><option value="">None</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <div className="field"><span>Tags</span><div className="tag-edit">{f.tags.map((x) => <button type="button" key={x} className="chip" aria-label={`Remove tag ${x}`} onClick={() => up({ tags: f.tags.filter((y) => y !== x) })}>#{x}<Icon name="close" size={13} /></button>)}
          <input aria-label="New tag" list="all-tags" placeholder="Add a tag" value={tag} onChange={(e) => (/[,\s]$/.test(e.target.value) && e.target.value.trim() ? addTag(e.target.value.replace(/,/g, '')) : setTag(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(tag) } }} /><datalist id="all-tags">{tagsOf(s).map((x) => <option key={x} value={x} />)}</datalist></div></div>

        <h3><Icon name="target" size={16} />Counts towards</h3>
        <div className="row">
          <Field label="Goal"><select value={f.goalId ?? ''} onChange={(e) => up({ goalId: e.target.value || null })}><option value="">None</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.year})</option>)}</select></Field>
          <Field label="Habit"><select value={f.habitId ?? ''} onChange={(e) => up({ habitId: e.target.value || null })}><option value="">None</option>{activeHabits(s).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
        </div>
        <Field label="Notes"><textarea rows={3} value={f.note} onChange={(e) => up({ note: e.target.value })} /></Field>
        <div className="form-end">
          {task && <button type="button" className="btn danger" onClick={() => { removeWithUndo('tasks', task.id, task.title); onClose() }}>Delete</button>}
          {task?.repeat && !task.doneOn && <button type="button" className="btn" onClick={() => { skipTask(task); onClose() }}>Skip this one</button>}
          <button className="btn primary" disabled={!f.title.trim()}>Save</button>
        </div>
      </form>
    </Sheet>
  )
}
