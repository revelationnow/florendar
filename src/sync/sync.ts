import { useSyncExternalStore } from 'react'
import { applyChanges, getState, isDurable, settingsOf, subscribe } from '../data/store'
import { Drive, DriveError } from './drive'
import { exchange, fresh, type Memory } from './exchange'
import { canSync, forget, renew, signIn, SignInError, type Token } from './google'

/** Keeps this device and the user's Google Drive in step while the planner is open. */
const EVERY = 30_000
const AFTER_CHANGE = 3000
const SLOWEST = 15 * 60_000

interface Saved { on: boolean; email: string; last: number; memory: Memory }
export type Phase = 'off' | 'syncing' | 'ok' | 'ask' | 'offline' | 'error'
export interface SyncState { phase: Phase; email: string; last: number; problem: string }

const KEY = 'planner.sync'
const TOKEN = 'planner.sync.token'
const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null } }
const write = (key: string, v: unknown) => { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)) } catch { /* starts over next time */ } }

const saved = () => read<Saved>(KEY)
const keep = (p: Partial<Saved>) => { const s = saved(); if (s) write(KEY, { ...s, ...p }) }

const before = canSync ? saved() : null
let state: SyncState = { phase: before?.on ? 'ok' : 'off', email: before?.email ?? '', last: before?.last ?? 0, problem: '' }
const subs = new Set<() => void>()
const set = (p: Partial<SyncState>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const useSync = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => state)

/** Sample data stays out of Drive. */
const sampling = () => settingsOf(getState()).sample

let running: Promise<number> | null = null
let dirty = false
let misses = 0
let timer: ReturnType<typeof setTimeout> | undefined
const later = (ms: number) => { clearTimeout(timer); if (saved()?.on) timer = setTimeout(() => void run(), ms) }

async function token(): Promise<Token> {
  const t = read<Token>(TOKEN)
  if (t && t.until > Date.now()) return t
  const next = await renew()
  write(TOKEN, next)
  return next
}

async function round(): Promise<number> {
  const s = saved()
  if (!s?.on) return 0
  const store = { get: getState, apply: applyChanges }
  // Turning sync off, or another account, while this runs must not be undone by a late save.
  const save = (memory: Memory) => { const x = saved(); if (x?.on && x.email === s.email) keep({ memory }) }
  const go = async (t: Token) => exchange(new Drive(t.value), store, saved()?.memory ?? s.memory, save)
  let t = await token()
  let r
  try { r = await go(t) } catch (e) {
    if (!(e instanceof DriveError && e.status === 401)) throw e
    await forget(t)
    write(TOKEN, null)
    t = await token()
    r = await go(t)
  }
  if (!saved()?.on) return 0
  const last = Date.now()
  keep({ last })
  set({ phase: 'ok', last, problem: r.newer ? 'Another device has a newer version of the planner. Update this one to get its changes.' : '' })
  return r.received
}

/** One at a time, also across open tabs. Resolves to how many changes came in. */
function run(): Promise<number> {
  if (running) return running
  if (!saved()?.on || sampling()) return Promise.resolve(0)
  clearTimeout(timer)
  const job = async () => {
    dirty = false
    const slow = setTimeout(() => { if (state.phase !== 'off') set({ phase: 'syncing' }) }, 400)
    try {
      const n = await round()
      misses = 0
      return n
    } catch (e) {
      dirty = true
      misses++
      if (saved()?.on) {
        if (e instanceof SignInError && e.kind === 'ask') set({ phase: 'ask', problem: '' })
        else if (!navigator.onLine || e instanceof TypeError || (e as Error).name === 'TimeoutError') set({ phase: 'offline', problem: '' })
        else set({ phase: 'error', problem: (e as Error).message })
      }
      return 0
    } finally { clearTimeout(slow) }
  }
  running = (navigator.locks ? navigator.locks.request('planner-sync', { ifAvailable: true }, (lock) => (lock ? job() : 0)) : job())
    .finally(() => {
      running = null
      if (state.phase === 'syncing') set({ phase: 'ok' })
      if (!document.hidden && state.phase !== 'ask') later(dirty && !misses ? AFTER_CHANGE : Math.min(EVERY * 2 ** misses, SLOWEST))
    })
  return running
}

export function startSync() {
  if (!canSync || !isDurable()) return
  let last = getState()
  subscribe(() => {
    if (getState() === last) return
    last = getState()
    dirty = true
    if (!running && state.phase !== 'ask' && !misses) later(AFTER_CHANGE)
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden || dirty) wake() })
  addEventListener('online', wake)
  // Another tab connected, reconnected or turned it off.
  addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== TOKEN) return
    const s = saved()
    if (!s?.on) { clearTimeout(timer); set({ phase: 'off', email: '', last: 0, problem: '' }) }
    else { set({ email: s.email, last: s.last, ...((state.phase === 'off' || (state.phase === 'ask' && read<Token>(TOKEN))) && { phase: 'ok', problem: '' }) }); if (e.key === TOKEN) later(AFTER_CHANGE) }
  })
  wake()
}
function wake() { misses = 0; void run() }

/** From a tap: the first connection, and again whenever Google wants a new sign-in. Resolves to how many changes came in. */
export async function connect(): Promise<number> {
  const old = saved()
  const t = await signIn(old?.on ? old.email : null)
  const email = await new Drive(t.value).email()
  if (old?.on && old.email && email !== old.email) throw new Error(`Sync uses ${old.email} here. To use another account, turn sync off first.`)
  write(TOKEN, t)
  if (!old?.on) write(KEY, { on: true, email, last: 0, memory: fresh(crypto.randomUUID()) } satisfies Saved)
  set({ phase: 'syncing', email, problem: '' })
  await running
  misses = 0
  const n = await run()
  if (state.phase === 'error') throw new Error(state.problem)
  if (state.phase === 'offline') throw new Error("Google Drive couldn't be reached. The planner keeps trying.")
  return n
}

export const syncNow = async () => { await running; misses = 0; await run() }

/** What is on this device stays. With `wipe`, everything the planner kept in Drive is removed too. */
export async function turnOff(wipe = false) {
  if (wipe) {
    await running
    const d = new Drive((await token()).value)
    keep({ on: false })
    try { for (const f of await d.list()) await d.remove(f.id) } catch (e) { keep({ on: true }); throw e }
  }
  clearTimeout(timer)
  write(KEY, null)
  write(TOKEN, null)
  set({ phase: 'off', email: '', last: 0, problem: '' })
}

/** After this device was emptied to begin properly: bring everything in Drive back in. */
export function startAgain() {
  const s = saved()
  if (!s?.on) return
  keep({ memory: fresh(s.memory.device) })
  later(0)
}
