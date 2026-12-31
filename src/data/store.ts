import { useSyncExternalStore } from 'react'
import { openBackend, type Backend } from './backend'
import { TASK_DEFAULTS } from './defaults'
import { TABLES, type Change, type Settings, type State, type TableId, type Tables, type Rec, type Task } from './types'

const empty = () => Object.fromEntries(TABLES.map((t) => [t, {}])) as unknown as State

let state = empty()
let backend: Backend | null = null
const subs = new Set<() => void>()
const failures = new Set<() => void>()

export const getState = () => state
export const isDurable = () => backend?.durable ?? true
export const onSaveError = (cb: () => void) => { failures.add(cb) }

/** Merge changes record by record; an older copy never replaces a newer one. Exported for tests. */
export function merge(base: State, changes: Change[]): { next: State; applied: Change[] } {
  const next = { ...base }
  const copied = new Set<TableId>()
  const applied: Change[] = []
  for (const c of changes) {
    const old = next[c.table][c.rec.id]
    if (old && old.updatedAt > c.rec.updatedAt) continue
    if (!copied.has(c.table)) {
      ;(next as Record<TableId, unknown>)[c.table] = { ...next[c.table] }
      copied.add(c.table)
    }
    ;(next[c.table] as Record<string, unknown>)[c.rec.id] = c.rec
    applied.push(c)
  }
  return { next, applied }
}

/** Fills in fields that records saved by an earlier version don't have. */
function upgrade(c: Change): Change {
  if (c.table !== 'tasks' || c.rec.steps) return c
  return { table: 'tasks', rec: { ...TASK_DEFAULTS, ...(c.rec as Partial<Task> & Rec), order: c.rec.createdAt } }
}

function commit(incoming: Change[], persist: boolean): Promise<void> {
  const changes = incoming.filter((c) => TABLES.includes(c.table)).map(upgrade)
  const { next, applied } = merge(state, changes)
  if (!applied.length) return Promise.resolve()
  state = next
  subs.forEach((f) => f())
  const saving = (persist && backend?.save(applied)) || Promise.resolve()
  saving.catch(() => failures.forEach((f) => f()))
  if (persist) lastSave = saving
  return saving
}

export async function boot() {
  backend = await openBackend()
  void commit(await backend.load(), false)
  // A deleted picture is kept only until the next start, so that Undo works.
  const pictures = Object.values(state.visions).filter((v) => v.deleted && v.image)
  if (pictures.length) commit(pictures.map((v) => record('visions', { id: v.id, image: null })), true)
  backend.onRemote((c) => void commit(c, false), reset)
}

let lastSave: Promise<void> = Promise.resolve()
/** When the latest change is saved on this device. Fails if it couldn't be. */
export const settled = () => lastSave

/** For backups and sync. Settles once the changes are saved on this device. */
export const applyChanges = (changes: Change[]) => commit(changes, true)

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2)

type Input<T extends TableId> = Partial<Tables[T]> & { id?: string }

let clock: number | null = null
/** Makes changes as of an earlier moment, so that they don't win over newer ones from another device. */
export function asOf(at: number, change: () => void) {
  clock = Math.min(at, Date.now())
  try { change() } finally { clock = null }
}

/** Never goes backwards for a record, even if the clock does, so the latest edit always wins. */
const stamp = (old?: { updatedAt: number }) => Math.max(clock ?? Date.now(), (old?.updatedAt ?? 0) + 1)

export function record<T extends TableId>(table: T, data: Input<T>): Change {
  const id = data.id ?? newId()
  const old = state[table][id] as Tables[T] | undefined
  const now = stamp(old)
  return { table, rec: { createdAt: now, ...old, ...data, id, updatedAt: now } } as unknown as Change
}

/** Create or change one record. New records must be given all their fields. */
export function put<T extends TableId>(table: T, data: Input<T>): string {
  const c = record(table, data)
  commit([c], true)
  return c.rec.id
}

export const putMany = (changes: Change[]) => commit(changes, true)

export const remove = (table: TableId, id: string) => put(table, { id, deleted: true } as Input<TableId>)
export const restore = (table: TableId, id: string) => put(table, { id, deleted: false } as Input<TableId>)

function reset() {
  state = empty()
  subs.forEach((f) => f())
}

export async function eraseAll() {
  await backend?.clear()
  reset()
}

export const live = <T extends TableId>(s: State, table: T): Tables[T][] =>
  (Object.values(s[table]) as Tables[T][]).filter((r) => !r.deleted)

export const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const useDb = () => useSyncExternalStore(subscribe, getState)

const defaults: Omit<Settings, 'id' | 'updatedAt' | 'createdAt'> = {
  name: '', currency: 'USD', weekStart: 1, scene: 'auto', booksPerYear: 12, hidden: [], onboarded: false, sample: false,
  remindTime: '09:00', remindDeadlines: true, habitNudge: null, scheme: null, order: [], looks: {}, follow: false, rank: {},
}
export const settingsOf = (s: State): Settings =>
  ({ id: 'main', updatedAt: 0, createdAt: 0, ...defaults, ...(s.settings.main as Partial<Settings> | undefined) })
export const setSettings = (p: Partial<Settings>) => put('settings', { ...settingsOf(state), ...p, id: 'main' })
