import { useEffect, useRef, useState } from 'react'
import { backupText, previewDownloads, restoreText, saveBackup } from '../data/backup'
import { eraseAll, isDurable, live, put, setSettings, settingsOf, useDb } from '../data/store'
import { DASH_CARDS } from './Today'
import { Card, Choice, Field, NumberInput, PageHead, Sheet, toast } from '../ui/ui'
import { FollowToggle, PrioritySheet } from '../cards/Tiles'
import { addWidget, hasWidgets, WIDGETS } from '../widgets/home'
import { SyncCard } from '../cards/Sync'
import { turnOff, useSync } from '../sync/sync'
import { Transfer } from '../cards/Transfer'
import { ColorsCard } from '../cards/Colors'
import { Icon } from '../ui/icons'
import { go } from '../ui/hooks'
import { askPermission, exactTimes, openExactTimes, permission, type Permission } from '../data/notify'
import { Capacitor } from '@capacitor/core'

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY', 'SGD', 'AED', 'CHF', 'SEK', 'BRL', 'MXN', 'ZAR']
/** The artifact preview saves files through claude.ai, and offers copying in case that isn't available. */
const PREVIEW = import.meta.env.MODE === 'single'

export function SettingsPage() {
  const s = useDb()
  const f = settingsOf(s)
  const [erase, setErase] = useState(false)
  const [ranks, setRanks] = useState(false)
  const [move, setMove] = useState(false)
  const [paste, setPaste] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  // Asked for early, so that the save itself happens within the tap.
  const downloads = useRef<Awaited<ReturnType<typeof previewDownloads>>>(null)
  useEffect(() => { if (PREVIEW) previewDownloads().then((d) => { downloads.current = d }, () => {}) }, [])
  const syncing = useSync().phase !== 'off'
  const resting = live(s, 'habits').filter((h) => h.archived)
  const restore = (text: string) => {
    try { const n = restoreText(text); setPaste(null); toast(`Backup merged, ${n.toLocaleString()} records`) } catch (e) { toast((e as Error).message) }
  }
  const save = async () => {
    try {
      if (PREVIEW && !downloads.current) { toast('Saving a file isn\'t possible here. Use "Copy a backup" instead.'); return }
      await saveBackup(downloads.current)
      if (PREVIEW) toast('Backup saved')
    } catch (e) {
      const code = (e as { code?: string })?.code
      if (code === 'declined' || /cancel/i.test(String(e))) return
      toast(PREVIEW ? 'The backup couldn\'t be saved here. Use "Copy a backup" instead.' : "The backup couldn't be saved")
    }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(backupText()); toast('Backup copied') } catch { toast("The backup couldn't be copied") }
  }
  return (
    <div className="page narrow">
      <PageHead kicker="Settings" title="Make it yours" />
      {!isDurable() && <p className="warn card">This browser isn't letting the planner save anything, so what you add will be lost when you close it. A private window is the usual reason.</p>}
      <Card title="You">
        <Field label="Name"><input value={f.name} onChange={(e) => setSettings({ name: e.target.value })} maxLength={30} autoComplete="given-name" /></Field>
        <div className="row"><Field label="Currency"><select value={f.currency} onChange={(e) => setSettings({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="Books a year"><NumberInput value={f.booksPerYear} onChange={(n) => setSettings({ booksPerYear: Math.round(n) })} /></Field></div>
        <div className="field"><span>Week starts on</span><Choice label="Week starts on" value={f.weekStart} onChange={(weekStart) => setSettings({ weekStart })} options={[{ id: 1, name: 'Monday' }, { id: 0, name: 'Sunday' }, { id: 6, name: 'Saturday' }]} /></div>
        <div className="field"><span>Garden sky</span><Choice label="Garden sky" value={f.scene} onChange={(scene) => setSettings({ scene })} options={[{ id: 'auto', name: 'Follow the clock' }, { id: 'dawn', name: 'Dawn' }, { id: 'day', name: 'Day' }, { id: 'dusk', name: 'Dusk' }, { id: 'night', name: 'Night' }]} /></div>
      </Card>
      <RemindersCard />
      {hasWidgets && <WidgetsCard />}
      <ColorsCard />
      <Card title="Today page" sub="Choose what shows up. On Today, drag a tile by the handle beside its title to move it, or tap the handle to change its size and color." action={(f.order.length > 0 || Object.keys(f.rank).length > 0 || f.hidden.length > 0 || Object.keys(f.looks).length > 0) && <button className="btn" onClick={() => { setSettings({ order: [], looks: {}, hidden: [], rank: {} }); toast('Back to the usual layout', () => setSettings({ order: f.order, looks: f.looks, hidden: f.hidden, rank: f.rank })) }}>Reset layout</button>}><div className="follow"><FollowToggle /><p className="hint">Tiles that matter now move to the top, like sleep in the morning, then habits, tasks and water. Moving a tile by hand changes its place for that part of the day only.</p>{f.follow && <button className="btn" onClick={() => setRanks(true)}>Set priorities</button>}</div><h3>Tiles to show</h3><div className="toggles">{DASH_CARDS.map((c) => <label key={c.id} className="toggle"><input type="checkbox" checked={!f.hidden.includes(c.id)} onChange={(e) => setSettings({ hidden: e.target.checked ? f.hidden.filter((x) => x !== c.id) : [...f.hidden, c.id] })} />{c.name}</label>)}</div></Card>
      {resting.length > 0 && <Card title="Resting habits"><ul className="plain">{resting.map((h) => <li key={h.id}>{h.name}<button className="btn" onClick={() => put('habits', { id: h.id, archived: false })}>Bring back</button></li>)}</ul></Card>}
      <SyncCard />
      <Card title="Your data" sub={`Everything is saved on this device${syncing ? ' and in your Google Drive' : ' only'}. Move it between your phone and computer, or keep a backup.`}>
        <button className="btn primary block mb" onClick={() => setMove(true)}><Icon name="qr" />Move to another device</button>
        <p className="hint mb"><b>QR codes only transfer text.</b> Photos on your vision board aren't copied. To bring those too, save a backup file here and restore it on the other device. It includes everything.</p>
        <div className="row"><button className="btn" onClick={save}>Save a backup</button><button className="btn" onClick={() => file.current?.click()}>Restore from a file</button></div>
        {PREVIEW && <div className="row mt"><button className="btn" onClick={copy}>Copy a backup</button><button className="btn" onClick={() => setPaste('')}>Paste a backup</button></div>}
        <input ref={file} type="file" accept={Capacitor.isNativePlatform() ? undefined : 'application/json,.json'} hidden onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) restore(await x.text()) }} />
        <button className="btn danger" onClick={() => setErase(true)}>Erase everything</button>
      </Card>
      {ranks && <PrioritySheet tiles={DASH_CARDS} onClose={() => setRanks(false)} />}
      {move && <Transfer onClose={() => setMove(false)} />}
      {paste != null && <Sheet title="Paste a backup" onClose={() => setPaste(null)}><Field label="Backup text"><textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)} /></Field><div className="form-end"><button className="btn primary" disabled={!paste.trim()} onClick={() => restore(paste)}>Merge it in</button></div></Sheet>}
      {erase && <Sheet title="Erase everything?" onClose={() => setErase(false)}><p>All habits, journal entries, goals and the rest will be removed from this device. This can't be undone, so save a backup first if you might want them.{syncing && ' Sync is turned off here first, so your other devices and the copy in Google Drive keep everything.'}</p><div className="form-end"><button className="btn" onClick={() => setErase(false)}>Keep it</button><button className="btn danger" onClick={async () => { await turnOff(); await eraseAll(); go('today') }}>Erase everything</button></div></Sheet>}
    </div>
  )
}

function WidgetsCard() {
  const add = async (kind: string) => { if (!(await addWidget(kind).catch(() => false))) toast('Touch and hold your home screen, choose Widgets, then Florendar') }
  return (
    <Card title="Home screen widgets" sub="Tap one to put it on your home screen. Touch and hold it there to change its size.">
      <div className="widget-picks">{WIDGETS.map((w) => <button key={w.id} className="btn" onClick={() => add(w.id)}><Icon name={w.icon} size={17} />{w.name}</button>)}</div>
      <p className="hint">What you tap on a widget shows up there at once. It reaches your other devices the next time you open the app.</p>
    </Card>
  )
}

function RemindersCard() {
  const f = settingsOf(useDb())
  const [p, setP] = useState<Permission | null>(null)
  const [exact, setExact] = useState(true)
  const native = Capacitor.isNativePlatform()
  useEffect(() => {
    const look = () => { void permission().then(setP).catch(() => setP('none')); void exactTimes().then(setExact).catch(() => {}) }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  return (
    <Card title="Reminders" sub={native ? 'They arrive even when the planner is closed.' : 'In a browser they arrive only while the planner is open. The Android app can remind you any time.'}>
      {p === 'ask' && <button className="btn primary" onClick={async () => setP(await askPermission())}>Allow notifications</button>}
      {(p === 'denied' || p === 'none') && <p className="hint">{p === 'none' || PREVIEW ? "Notifications aren't available here, so reminders show inside the planner." : `Notifications are blocked. You can allow them in your ${native ? 'phone' : 'browser'}'s settings for the planner.`}</p>}
      {p === 'granted' && <p className="hint">Notifications are on.</p>}
      {native && p === 'granted' && !exact && <button className="btn" onClick={() => void openExactTimes()}>Allow exact times</button>}
      <Field label="Remind me at, when there's no set time"><input type="time" value={f.remindTime} onChange={(e) => e.target.value && setSettings({ remindTime: e.target.value })} /></Field>
      <label className="toggle"><input type="checkbox" checked={f.remindDeadlines} onChange={(e) => setSettings({ remindDeadlines: e.target.checked })} />On the morning of a deadline</label>
      <label className="toggle"><input type="checkbox" checked={!!f.habitNudge} onChange={(e) => { setSettings({ habitNudge: e.target.checked ? '20:00' : null }); if (e.target.checked) void askPermission().then(setP) }} />An evening nudge when habits are still open</label>
      {f.habitNudge && <Field label="Nudge at"><input type="time" value={f.habitNudge} onChange={(e) => e.target.value && setSettings({ habitNudge: e.target.value })} /></Field>}
    </Card>
  )
}
