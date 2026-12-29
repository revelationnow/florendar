import { useEffect, useState } from 'react'
import { canSync, prepare, quietRenewal, SignInError } from '../sync/google'
import { connect, syncNow, turnOff, useSync } from '../sync/sync'
import { getState, isDurable, settingsOf, useDb } from '../data/store'
import { Icon } from '../ui/icons'
import { Card, IconButton, Sheet, toast } from '../ui/ui'

const ago = (t: number) => {
  const min = Math.floor((Date.now() - t) / 60_000)
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** Google's part has to be loaded before the tap, or browsers block its window. */
function useConnect(done?: (received: number) => void) {
  const [busy, setBusy] = useState(false)
  useEffect(() => { prepare().catch(() => {}) }, [])
  return { busy, press: async () => {
    setBusy(true)
    try { const n = await connect(); if (done) done(n); else toast('Sync is on') } catch (e) {
      if (!(e instanceof SignInError && e.kind === 'closed')) toast((e as Error).message || "Google couldn't be reached.")
    } finally { setBusy(false) }
  } }
}

export function SyncCard() {
  const s = useSync()
  const sample = settingsOf(useDb()).sample
  const [off, setOff] = useState(false)
  const [, tick] = useState(0)
  useEffect(() => { const k = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(k) }, [])
  if (!isDurable()) return null
  if (!canSync) return <Card title="Automatic sync"><p className="hint">Sync through your own Google Drive works in the Android app and in the web version on its own address. It isn't available here.</p></Card>
  const status = {
    off: '', syncing: 'Syncing', ok: s.last ? `In step, checked ${ago(s.last)}` : 'Waiting for the first sync', ask: 'Paused until you reconnect',
    offline: "Google Drive can't be reached right now. Your changes are saved here and sync later.", error: "Sync isn't working. It will keep trying.",
  }[s.phase]
  return (
    <Card title="Automatic sync" sub={s.phase === 'off' ? 'Keep your phone, tablet and computer in step through your own Google Drive. The planner only sees its own hidden folder there, not your files.' : s.email || 'Google Drive'}>
      {s.phase === 'off' ? <ConnectButton sample={sample} /> : <>
        <p className="sync-status" data-phase={s.phase} role="status"><i />{status}</p>
        {s.problem && <p className="hint">{s.problem}</p>}
        <div className="row">
          {s.phase === 'ask' ? <Reconnect /> : <button className="btn" disabled={s.phase === 'syncing'} onClick={() => void syncNow()}>Sync now</button>}
          <button className="btn" onClick={() => setOff(true)}>Turn off sync</button>
        </div>
        <p className="hint mt">Syncs while the planner is open, photos included. If the same thing is changed on two devices, the latest change is kept.{!quietRenewal && ' Google asks browsers to reconnect after about an hour, with one click.'}</p>
      </>}
      <PrivacyLink />
      {off && <TurnOff onClose={() => setOff(false)} />}
    </Card>
  )
}

function ConnectButton({ sample }: { sample: boolean }) {
  const { busy, press } = useConnect()
  if (sample) return <p className="hint">You're looking at sample data. Start your own planner first, from the Today page, then connect.</p>
  return <button className="btn primary block" disabled={busy} onClick={press}><Icon name="cloud" />{busy ? 'Connecting' : 'Connect Google Drive'}</button>
}

function Reconnect() {
  const { busy, press } = useConnect()
  return <button className="btn primary" disabled={busy} onClick={press}>Reconnect</button>
}

function TurnOff({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const go = async (wipe: boolean) => {
    setBusy(true)
    try { await turnOff(wipe); toast(wipe ? 'Sync is off and the Drive copy is deleted' : 'Sync is off'); onClose() } catch (e) {
      toast(e instanceof SignInError ? 'Reconnect first, then delete the Drive copy' : "The Drive copy couldn't be deleted. Try again when you're online."); setBusy(false)
    }
  }
  return <Sheet title="Turn off sync?" onClose={onClose}><p>Everything on this device stays. Your other devices stay connected. If you delete the copy in Drive, turn sync off on them too, or they will put it back.</p><div className="form-end wrap"><button className="btn danger" disabled={busy} onClick={() => go(true)}>Turn off and delete Drive copy</button><button className="btn primary" disabled={busy} onClick={() => go(false)}>Turn off here</button></div></Sheet>
}

/** One quiet line when Google wants a tap before syncing goes on. */
export function SyncBar() {
  const s = useSync()
  const [hidden, setHidden] = useState(false)
  if (s.phase !== 'ask' || hidden) return null
  return <div className="sync-bar" role="status"><Icon name="cloud" /><span>Sync is paused</span><Reconnect /><IconButton icon="close" label="Not now" onClick={() => setHidden(true)} /></div>
}

/** The preview is a single page without it. */
export const PrivacyLink = () => import.meta.env.MODE === 'single' ? null : <p className="hint privacy"><a href="./privacy.html">Privacy</a></p>

/** For a second device: skip setting up and bring in what is in Drive. */
export function WelcomeSync() {
  const { busy, press } = useConnect(() => toast(settingsOf(getState()).onboarded ? 'Your planner is here' : 'Connected. There is no planner in this Drive yet, so set one up here.'))
  const s = useSync()
  if (!canSync || !isDurable() || (s.phase !== 'off' && !busy && s.phase !== 'ask')) return null
  return <button type="button" className="btn block" disabled={busy} onClick={press}><Icon name="cloud" />{busy ? 'Connecting' : 'I already have a planner, sync it'}</button>
}
