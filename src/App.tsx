import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { AREAS, COLORS } from './data/areas'
import { Flower } from './art/Flower'
import { Scene, sceneFor } from './art/Scene'
import { stopTimer, useTimer } from './data/actions'
import { restoreText } from './data/backup'
import type { Day } from './data/dates'
import { parseExpense } from './data/parse'
import { loadSample, plantStarters, STARTERS, STARTER_DEFAULTS } from './data/seed'
import { overview } from './data/stats'
import { getState, isDurable, onSaveError, put, setSettings, settingsOf, useDb } from './data/store'
import type { AreaId, Task } from './data/types'
import { BookForm, LibraryPage } from './pages/Library'
import { AreaPage, NotesPage, ResetPage, VisionPage } from './pages/Boards'
import { CalendarPage } from './pages/Calendar'
import { GoalForm, GoalsPage } from './pages/Goals'
import { HabitForm } from './cards/HabitSheets'
import { JournalPage } from './pages/Journal'
import { money, MoneyPage } from './pages/Money'
import { SettingsPage } from './pages/Settings'
import { TasksPage } from './pages/Tasks'
import { TodayPage } from './pages/Today'
import { TaskComposer, TaskForm } from './cards/TaskParts'
import { PrivacyLink, SyncBar, WelcomeSync } from './cards/Sync'
import { startSync } from './sync/sync'
import { startWidgets } from './widgets/home'
import { startReminders } from './data/notify'
import { applyScheme, DEFAULT_SCHEME } from './ui/theme'
import { go, useNow, usePage } from './ui/hooks'
import { Icon } from './ui/icons'
import { Choice, closeTopSheet, IconButton, Sheet, Toaster, toast } from './ui/ui'

const NAV = [
  { id: 'today', name: 'Today', icon: 'home' }, { id: 'tasks', name: 'Tasks', icon: 'tasks' }, { id: 'calendar', name: 'Calendar', icon: 'calendar' }, { id: 'goals', name: 'Goals', icon: 'target' },
  { id: 'journal', name: 'Journal', icon: 'journal' }, { id: 'library', name: 'Library', icon: 'book' }, { id: 'money', name: 'Money', icon: 'wallet' },
  { id: 'vision', name: 'Vision board', icon: 'image' }, { id: 'notes', name: 'Notes', icon: 'note' }, { id: 'reset', name: 'Weekly reset', icon: 'reset' },
]

export function App() {
  const s = useDb()
  const f = settingsOf(s)
  const page = usePage()
  const { day, minute, hour } = useNow()
  const [quick, setQuick] = useState(false)
  const [menu, setMenu] = useState(false)
  const [task, setTask] = useState<string | null>(null)
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('planner.slim') === '1' } catch { return false } })

  useEffect(() => {
    startReminders((id) => { if (id) setTask(id); else go('today') })
    startSync()
    startWidgets((target) => { if (target === 'add' && settingsOf(getState()).onboarded) setQuick(true); else openFromWidget(target) })
    onSaveError(() => toast("The last change couldn't be saved on this device"))
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (settingsOf(getState()).onboarded) setQuick(true) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const h = import('@capacitor/app').then(({ App: Native }) => Native.addListener('backButton', () => {
      if (closeTopSheet()) return
      if (location.hash.slice(1) && location.hash !== '#today') go('today')
      else Native.minimizeApp()
    }))
    return () => { h.then((x) => x.remove()) }
  }, [])
  useLayoutEffect(() => applyScheme(f.scheme ?? DEFAULT_SCHEME), [f.scheme])
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0) }, [page])

  if (!f.onboarded) return <><Welcome hour={hour} /><Toaster /></>
  const collapse = () => { setSlim(!slim); try { localStorage.setItem('planner.slim', slim ? '0' : '1') } catch { /* only a preference */ } }
  const area = page.startsWith('area-') ? AREAS.find((a) => a.id === page.slice(5)) : undefined
  const link = (n: { id: string; name: string; icon: string }) => <a key={n.id} href={`#${n.id}`} aria-current={page === n.id ? 'page' : undefined} title={n.name} onClick={() => setMenu(false)}><Icon name={n.icon} /><span>{n.name}</span></a>
  const o = overview(s, day)
  const tab = (id: string) => { const n = NAV.find((x) => x.id === id)!; return <a href={`#${id}`} aria-current={page === id ? 'page' : undefined}><Icon name={n.icon} size={21} /><span>{n.name}</span></a> }

  return (
    <div className={slim ? 'app slim' : 'app'}>
      <nav className="side" aria-label="Main">
        <div className="side-top"><IconButton icon="panel" label={slim ? 'Open sidebar' : 'Collapse sidebar'} onClick={collapse} /></div>
        <button className="quick" onClick={() => setQuick(true)} title="Quick add"><Icon name="plus" /><span>Quick add</span><kbd>{/Mac/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'}</kbd></button>
        {NAV.map(link)}
        <h2>Life areas</h2>
        {AREAS.map((a) => link({ id: `area-${a.id}`, name: a.name, icon: a.icon }))}
        <div className="side-end">{link({ id: 'preferences', name: 'Settings', icon: 'settings' })}<p title={`Level ${o.level.level}`}><b>{o.level.level}</b><span>Forest level</span></p></div>
      </nav>
      <main>
        <SyncBar />
        {area ? <AreaPage key={area.id} id={area.id as AreaId} day={day} /> : page === 'tasks' ? <TasksPage day={day} /> : page === 'calendar' ? <CalendarPage day={day} /> : page === 'goals' ? <GoalsPage day={day} />
          : page === 'journal' ? <JournalPage day={day} /> : page === 'library' ? <LibraryPage day={day} /> : page === 'money' ? <MoneyPage day={day} />
          : page === 'vision' ? <VisionPage /> : page === 'notes' ? <NotesPage /> : page === 'reset' ? <ResetPage day={day} />
          : page === 'preferences' ? <SettingsPage /> : <TodayPage day={day} minute={minute} hour={hour} />}
      </main>
      <nav className="tabs" aria-label="Main">
        {tab('today')}{tab('tasks')}
        <button className="tab-add" aria-label="Quick add" onClick={() => setQuick(true)}><Icon name="plus" size={24} /></button>
        {tab('calendar')}
        <button onClick={() => setMenu(true)}><Icon name="menu" size={21} /><span>More</span></button>
      </nav>
      {menu && <Sheet title="Your planner" onClose={() => setMenu(false)}><div className="menu">{NAV.slice(1).map(link)}{link({ id: 'preferences', name: 'Settings', icon: 'settings' })}</div><h3>Life areas</h3><div className="menu">{AREAS.map((a) => link({ id: `area-${a.id}`, name: a.name, icon: a.icon }))}</div></Sheet>}
      {task && s.tasks[task] && !s.tasks[task].deleted && <TaskForm key={task} task={s.tasks[task]} onClose={() => setTask(null)} />}
      {quick && <QuickAdd day={day} onClose={() => setQuick(false)} />}
      <TimerPill />
      <Toaster />
    </div>
  )
}

/** `tasks`, `today/water` for a tile, or `today/breathe` which also begins a round. */
function openFromWidget(target: string) {
  if (!settingsOf(getState()).onboarded) return
  const [page, tile] = target.split('/')
  closeTopSheet()
  go(page)
  if (tile) setTimeout(() => {
    document.querySelector(`[data-tile="${tile}"]`)?.scrollIntoView({ block: 'center' })
    if (tile === 'breathe') dispatchEvent(new Event('florendar:breathe'))
  }, 250)
}

function TimerPill() {
  const t = useTimer()
  const s = useDb()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!t) return
    const k = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(k)
  }, [t])
  const h = t && s.habits[t.habitId]
  if (!t || !h) return null
  const sec = Math.max(0, Math.floor((Date.now() - t.startedAt) / 1000))
  const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
  return <div className="timer" style={{ '--petal': COLORS[h.color].petal } as React.CSSProperties}><Icon name={h.icon} /><span>{h.name}<b>{clock}</b></span><button className="btn primary" onClick={() => stopTimer()}>Finish</button><IconButton icon="close" label="Discard timer" onClick={() => stopTimer(false)} /></div>
}

type Kind = 'task' | 'expense' | 'note' | 'habit' | 'goal' | 'book'
function QuickAdd({ day, onClose }: { day: Day; onClose: () => void }) {
  const s = useDb()
  const [kind, setKind] = useState<Kind>('task')
  const [text, setText] = useState('')
  const [form, setForm] = useState<Kind | null>(null)
  const [more, setMore] = useState<Partial<Task> | null>(null)
  if (more) return <TaskForm preset={more} onClose={onClose} />
  if (form === 'habit') return <HabitForm onClose={onClose} />
  if (form === 'goal') return <GoalForm year={+day.slice(0, 4)} onClose={onClose} />
  if (form === 'book') return <BookForm onClose={onClose} />
  const x = parseExpense(text)
  const cur = settingsOf(s).currency
  const preview = !text.trim() ? (kind === 'expense' ? 'Try “12.50 lunch”' : 'Anything worth keeping')
    : kind === 'expense' ? (x ? `${money(x.amount, cur)}, ${x.category}` : 'Add an amount, like 12.50') : 'Saves to Notes'
  const add = () => {
    if (!text.trim()) return
    if (kind === 'expense') { if (!x) return; put('txns', { ...x, day, kind: 'expense' }); toast(`${money(x.amount, cur)} added to ${x.category}`) }
    else { put('notes', { title: '', body: text.trim(), color: 'indigo', pinned: false }); toast('Note saved') }
    onClose()
  }
  return (
    <Sheet title="Quick add" onClose={onClose}>
      <Choice label="What to add" value={kind} onChange={(k) => (k === 'habit' || k === 'goal' || k === 'book' ? setForm(k) : setKind(k))}
          options={[{ id: 'task', name: 'Task' }, { id: 'expense', name: 'Expense' }, { id: 'note', name: 'Note' }, { id: 'habit', name: 'Habit' }, { id: 'goal', name: 'Goal' }, { id: 'book', name: 'Book' }]} />
      {kind === 'task' ? <TaskComposer autoFocus onDone={onClose} onMore={setMore} /> : <form key={kind} onSubmit={(e) => { e.preventDefault(); add() }}>
        <input className="quick-input" aria-label={kind} value={text} onChange={(e) => setText(e.target.value)} autoFocus enterKeyHint="done" placeholder={kind === 'expense' ? '12.50 lunch' : 'Write it down'} />
        <p className="hint" aria-live="polite">{preview}</p>
        <div className="form-end"><button className="btn primary" disabled={!text.trim() || (kind === 'expense' && !x)}>Add</button></div>
      </form>}
    </Sheet>
  )
}

function Welcome({ hour }: { hour: number }) {
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [picked, setPicked] = useState(STARTER_DEFAULTS)
  const file = useRef<HTMLInputElement>(null)
  const begin = () => {
    plantStarters(picked)
    setSettings({ name: name.trim(), onboarded: true })
    if (isDurable()) navigator.storage?.persist?.().catch(() => {})
  }
  return (
    <div className="welcome">
      <Scene scene={sceneFor(hour)} />
      <div className="welcome-card">
        {step === 0 ? (
          <form onSubmit={(e) => { e.preventDefault(); setStep(1) }}>
            <h1>Plan your days softly</h1>
            <p>Habits become flowers, days become a garden. Everything is saved on this device.</p>
            <label className="field"><span>What should we call you?</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" /></label>
            <button className="btn primary block">Choose my first habits</button>
            <button type="button" className="btn block" onClick={() => loadSample(name.trim())}>Look around with sample data</button>
            <WelcomeSync />
            <button type="button" className="btn block" onClick={() => file.current?.click()}>Restore a backup</button>
            <input ref={file} type="file" accept={Capacitor.isNativePlatform() ? undefined : 'application/json,.json'} hidden onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) try { restoreText(await x.text()); toast('Your planner is here') } catch (err) { toast((err as Error).message) } }} />
            <PrivacyLink />
          </form>
        ) : (
          <>
            <h1>What will you grow?</h1>
            <p>Start with a few. You can change them any time.</p>
            <div className="starters">{STARTERS.map((h, i) => <button key={h.name} aria-pressed={picked.includes(i)} style={{ '--tile': COLORS[h.color].tile } as React.CSSProperties} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b))}><Flower kind={h.flower} color={COLORS[h.color].petal} progress={picked.includes(i) ? 1 : 0.2} />{h.name}</button>)}</div>
            <button className="btn primary block" onClick={begin}>{picked.length ? `Plant ${picked.length} ${picked.length === 1 ? 'habit' : 'habits'}` : 'Start with an empty garden'}</button>
          </>
        )}
      </div>
    </div>
  )
}
