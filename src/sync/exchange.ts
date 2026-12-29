import { pack, unpack } from '../data/beam'
import { TABLES, type Change, type Habit, type State, type Vision } from '../data/types'
import { DriveError, type Drive, type DriveFile } from './drive'

/**
 * Every device writes one file of its own, holding everything it knows, and reads the others' files.
 * No two devices ever write the same file, so nothing can be overwritten, and Drive needs no locking.
 * Records are then merged one by one, newest wins. Photos are files of their own, named by their content.
 */
export const VERSION = 1
const DEVICE = /^device-.+\.json\.gz$/
const PHOTO = /^photo-([0-9a-f]{64})$/
const MARK = 'photo:'
const DAY = 86_400_000

/** What one device remembers between runs. */
export interface Memory {
  device: string
  /** False until this device has merged with the Drive once. */
  joined: boolean
  /** Files already merged, by id, with their checksum at the time. */
  seen: Record<string, string>
  /** Fingerprint of what this device last uploaded. */
  sent: string
}
export const fresh = (device: string): Memory => ({ device, joined: false, seen: {}, sent: '' })

type Store = { get: () => State; apply: (c: Change[]) => Promise<void> }
type Folder = Pick<Drive, 'list' | 'read' | 'create' | 'replace' | 'remove'>
interface Payload { app: 'planner'; version: number; records: Change[] }

const text = (s: string) => new TextEncoder().encode(s)
const hash = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('')

const known = new Map<string, { image: string; hash: string }>()
async function photoHash(v: Vision) {
  const had = known.get(v.id)
  if (had?.image === v.image) return had.hash
  const h = await hash(text(v.image!))
  known.set(v.id, { image: v.image!, hash: h })
  return h
}

/** On the first run here, the planner already in Drive wins over the one just set up on this device. */
export function joining(mine: State, theirs: Change[], now: number): Change[] {
  const out: Change[] = []
  const settings = theirs.filter((c) => c.table === 'settings').sort((a, b) => b.rec.updatedAt - a.rec.updatedAt)[0]
  const own = mine.settings.main
  if (settings && own && own.updatedAt >= settings.rec.updatedAt) out.push({ ...settings, rec: { ...settings.rec, updatedAt: Math.max(now, own.updatedAt + 1) } } as Change)
  // The same starter habits, picked again on a second device and not used yet, would show up twice.
  const names = new Set(theirs.filter((c) => c.table === 'habits' && !c.rec.deleted).map((c) => (c.rec as Habit).name))
  const ids = new Set(theirs.map((c) => c.rec.id))
  const used = new Set(Object.values(mine.logs).filter((l) => l.value > 0).map((l) => l.habitId))
  for (const h of Object.values(mine.habits)) if (!h.deleted && !ids.has(h.id) && !used.has(h.id) && names.has(h.name)) out.push({ table: 'habits', rec: { ...h, deleted: true, updatedAt: Math.max(now, h.updatedAt + 1) } })
  return out
}

export interface Outcome { received: number; sent: boolean; newer: boolean }

/** One round. Safe to stop anywhere: a later round picks up what is missing. */
export async function exchange(drive: Folder, store: Store, memory: Memory, save: (m: Memory) => void, now = Date.now()): Promise<Outcome> {
  const files = await drive.list()
  const photos = new Map(files.flatMap((f) => { const m = PHOTO.exec(f.name); return m ? [[m[1], f] as const] : [] }))
  const devices = files.filter((f) => DEVICE.test(f.name))
  const mine = devices.find((f) => f.name === `device-${memory.device}.json.gz`)
  const m: Memory = { ...memory, seen: Object.fromEntries(Object.entries(memory.seen).filter(([id]) => devices.some((f) => f.id === id))) }
  let newer = false

  // Receive.
  const incoming: Change[] = []
  const merged: DriveFile[] = []
  for (const f of devices.filter((f) => m.seen[f.id] !== f.md5Checksum)) {
    let zipped: Uint8Array
    try { zipped = await drive.read(f.id) } catch (e) {
      if (e instanceof DriveError && e.status === 404) continue
      throw e
    }
    let body: Payload | null = null
    try { body = JSON.parse(await unpack(zipped)) as Payload } catch { /* not a file this app wrote whole */ }
    if (body?.app !== 'planner' || !Array.isArray(body.records)) continue
    if (body.version > VERSION) { newer = true; continue }
    incoming.push(...body.records.filter((c) => c && TABLES.includes(c.table) && typeof c.rec?.id === 'string' && Number.isFinite(c.rec.updatedAt)))
    merged.push(f)
  }
  const best = new Map<string, Change>()
  for (const c of incoming) {
    const key = `${c.table}/${c.rec.id}`
    if (c.rec.updatedAt > (best.get(key)?.rec.updatedAt ?? store.get()[c.table][c.rec.id]?.updatedAt ?? -1)) best.set(key, c)
  }
  const news: Change[] = []
  let whole = true
  for (const c of best.values()) {
    const v = c.rec as Vision
    if (c.table !== 'visions' || !v.image?.startsWith(MARK)) { news.push(c); continue }
    const file = photos.get(v.image.slice(MARK.length))
    try {
      if (!file) throw new DriveError(404, 'photo')
      news.push({ table: 'visions', rec: { ...v, image: new TextDecoder().decode(await drive.read(file.id)) } })
    } catch (e) {
      // Its owner uploads a missing photo again on its next round, so leave the record for then.
      if (e instanceof DriveError && e.status === 404) whole = false
      else throw e
    }
  }
  // Checked again by the store, since the user may have changed something meanwhile.
  const still = news.filter((c) => c.rec.updatedAt > (store.get()[c.table][c.rec.id]?.updatedAt ?? -1))
  const first = m.joined ? [] : joining(store.get(), incoming, now)
  // Saved here before the files count as merged.
  if (still.length) await store.apply(still)
  if (first.length) await store.apply(first)
  if (whole) for (const f of merged) m.seen[f.id] = f.md5Checksum
  m.joined = true
  save(m)

  // Send: photos first, so that nobody reads about a photo that isn't there yet.
  const s = store.get()
  const records: Change[] = []
  const wanted = new Set<string>()
  for (const table of TABLES) for (const rec of Object.values(s[table]).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const v = rec as Vision
    if (table !== 'visions' || !v.image) { records.push({ table, rec } as Change); continue }
    if (v.deleted) { records.push({ table, rec: { ...v, image: null } }); continue }
    const h = await photoHash(v)
    wanted.add(h)
    if (!photos.has(h)) photos.set(h, await drive.create(`photo-${h}`, text(v.image)))
    records.push({ table, rec: { ...v, image: MARK + h } })
  }
  const body = text(JSON.stringify({ app: 'planner', version: VERSION, records } satisfies Payload))
  const print = await hash(body)
  let sent = false
  if (!mine || print !== m.sent) {
    const zipped = await pack(new TextDecoder().decode(body))
    const name = `device-${m.device}.json.gz`
    const f = mine ? await drive.replace(mine.id, zipped) : await drive.create(name, zipped)
    m.seen[f.id] = f.md5Checksum
    m.sent = print
    sent = true
    save(m)
  }

  // Photos nobody here shows any more. A week's grace covers devices that haven't caught up.
  if (whole && !newer && sent) for (const [h, f] of photos) if (!wanted.has(h) && now - Date.parse(f.createdTime) > 7 * DAY) await drive.remove(f.id)
  return { received: still.length, sent, newer }
}
