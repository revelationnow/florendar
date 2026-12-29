import { describe, expect, it } from 'vitest'
import { merge } from '../src/data/store'
import { exchange, fresh, type Memory } from '../src/sync/exchange'
import { DriveError, type DriveFile } from '../src/sync/drive'
import { pack } from '../src/data/beam'
import { TABLES, type Change, type State } from '../src/data/types'

const DAY = 86_400_000
class FakeDrive {
  files = new Map<string, DriveFile & { body: Uint8Array }>()
  n = 0
  now = Date.now()
  fail: string | null = null
  private file(id: string, name: string, body: Uint8Array, createdTime: string) { const f = { id, name, body, createdTime, md5Checksum: `sum${++this.n}` }; this.files.set(id, f); return f }
  async list() { return [...this.files.values()].map(({ body: _, ...f }) => f) }
  async read(id: string) { const f = this.files.get(id); if (!f) throw new DriveError(404, 'gone'); return f.body }
  async create(name: string, body: Uint8Array) { if (this.fail && name.startsWith(this.fail)) throw new DriveError(500, 'down'); return this.file(`f${this.n}`, name, body, new Date(this.now).toISOString()) }
  async replace(id: string, body: Uint8Array) { const f = this.files.get(id)!; return this.file(id, f.name, body, f.createdTime) }
  async remove(id: string) { this.files.delete(id) }
  names = (start: string) => [...this.files.values()].filter((f) => f.name.startsWith(start)).length
}
class Device {
  state = Object.fromEntries(TABLES.map((t) => [t, {}])) as unknown as State
  memory: Memory
  constructor(id: string, private drive: FakeDrive) { this.memory = fresh(id) }
  put(table: string, rec: object) { this.state = merge(this.state, [{ table, rec: { createdAt: 1, updatedAt: 1, ...rec } } as unknown as Change]).next }
  sync(now?: number) {
    return exchange(this.drive, { get: () => this.state, apply: async (c) => { this.state = merge(this.state, c).next } }, this.memory, (m) => { this.memory = structuredClone(m) }, now)
  }
}
const setup = () => { const d = new FakeDrive(); return { d, a: new Device('a', d), b: new Device('b', d) } }
const task = (id: string, title: string, updatedAt = 1, more = {}) => ({ id, title, updatedAt, steps: [], ...more })

describe('sync', () => {
  it('merges what each device added, and then rests', async () => {
    const { a, b } = setup()
    a.put('tasks', task('1', 'From A')); b.put('tasks', task('2', 'From B'))
    await a.sync(); await b.sync(); await a.sync(); await b.sync()
    expect(Object.keys(a.state.tasks).sort()).toEqual(['1', '2'])
    expect(b.state.tasks).toEqual(a.state.tasks)
    expect(await a.sync()).toMatchObject({ received: 0, sent: false })
    expect(await b.sync()).toMatchObject({ received: 0, sent: false })
  })
  it('keeps the latest edit of the same record, whichever device syncs first', async () => {
    const { a, b } = setup()
    a.put('tasks', task('1', 'Old')); await a.sync(); await b.sync()
    a.put('tasks', task('1', 'Earlier edit', 5)); b.put('tasks', task('1', 'Later edit', 9))
    await b.sync(); await a.sync(); await b.sync()
    expect(a.state.tasks['1'].title).toBe('Later edit')
    expect(b.state.tasks['1'].title).toBe('Later edit')
  })
  it('carries deletions and never brings the record back', async () => {
    const { a, b } = setup()
    a.put('tasks', task('1', 'Gone soon')); await a.sync(); await b.sync()
    a.put('tasks', task('1', 'Gone soon', 5, { deleted: true }))
    await b.sync(); await a.sync(); await b.sync(); await a.sync()
    expect(b.state.tasks['1'].deleted).toBe(true); expect(a.state.tasks['1'].deleted).toBe(true)
  })
  it('keeps an edit made while a round is running', async () => {
    const { d, a, b } = setup()
    a.put('tasks', task('1', 'Remote', 5)); await a.sync()
    const read = d.read.bind(d)
    d.read = async (id) => { const r = await read(id); b.put('tasks', task('1', 'Typed just now', 8)); return r }
    await b.sync()
    expect(b.state.tasks['1'].title).toBe('Typed just now')
  })
  it('moves photos once, and cleans up after a week', async () => {
    const { d, a, b } = setup()
    a.put('visions', { id: 'v', caption: 'Sea', image: 'data:image/jpeg;base64,AAAA' })
    await a.sync(); await b.sync()
    expect(b.state.visions.v.image).toBe('data:image/jpeg;base64,AAAA')
    expect(d.names('photo-')).toBe(1)
    a.put('visions', { id: 'v', caption: 'Sea', image: null, updatedAt: 5 })
    await a.sync(); expect(d.names('photo-')).toBe(1)
    await b.sync(); a.put('tasks', task('1', 'x')); await a.sync(Date.now() + 8 * DAY)
    expect(d.names('photo-')).toBe(0)
    expect(b.state.visions.v.image).toBe(null)
  })
  it('waits for a missing photo instead of losing it, and its owner puts it back', async () => {
    const { d, a, b } = setup()
    a.put('visions', { id: 'v', image: 'data:x' }); await a.sync()
    for (const [id, f] of d.files) if (f.name.startsWith('photo-')) d.files.delete(id)
    await b.sync(); expect(b.state.visions.v).toBeUndefined()
    await a.sync(); await b.sync()
    expect(b.state.visions.v.image).toBe('data:x')
  })
  it('never announces a photo that failed to upload', async () => {
    const { d, a } = setup()
    a.put('visions', { id: 'v', image: 'data:x' }); d.fail = 'photo-'
    await expect(a.sync()).rejects.toThrow(); expect(d.names('device-')).toBe(0)
    d.fail = null; await a.sync(); expect(d.names('device-')).toBe(1)
  })
  it('lets the planner in Drive win over one just set up on a new device', async () => {
    const { a, b } = setup()
    a.put('settings', { id: 'main', name: 'Mine', order: ['water'], updatedAt: 5 }); a.put('habits', { id: 'h1', name: 'Read' })
    await a.sync()
    b.put('settings', { id: 'main', name: 'New', order: [], updatedAt: 900 })
    b.put('habits', { id: 'h2', name: 'Read' }); b.put('habits', { id: 'h3', name: 'Gym' })
    await b.sync(); await a.sync()
    for (const s of [a.state, b.state]) {
      expect(s.settings.main).toMatchObject({ name: 'Mine', order: ['water'] })
      expect(Object.values(s.habits).filter((h) => !h.deleted).map((h) => h.name).sort()).toEqual(['Gym', 'Read'])
    }
    // Only the first time: later changes from either side count as usual.
    const later = b.state.settings.main.updatedAt + 1
    b.put('settings', { ...b.state.settings.main, name: 'Changed', updatedAt: later }); await b.sync(); await a.sync()
    expect(a.state.settings.main.name).toBe('Changed')
  })
  it('leaves files from a newer version alone, and skips damaged ones', async () => {
    const { d, a } = setup()
    await d.create('device-z.json.gz', await pack(JSON.stringify({ app: 'planner', version: 2, records: [{ table: 'tasks', rec: task('9', 'Future') }] })))
    await d.create('device-y.json.gz', new Uint8Array([1, 2, 3]))
    expect(await a.sync()).toMatchObject({ received: 0, newer: true })
    expect(a.state.tasks).toEqual({}); expect(d.names('device-')).toBe(3)
  })
  it('uploads again when the copy in Drive was deleted', async () => {
    const { d, a } = setup()
    a.put('tasks', task('1', 'Keep')); await a.sync(); d.files.clear()
    expect((await a.sync()).sent).toBe(true); expect(d.names('device-')).toBe(1)
  })
})
