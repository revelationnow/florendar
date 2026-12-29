import type { Change } from './types'

/**
 * Where records live. The app only talks to this interface, so sync can be added as a second backend
 * that sends `save` changes to a server and calls `onRemote` with what other devices changed.
 * The store already merges incoming changes by `updatedAt`.
 */
export interface Backend {
  /** false when nothing can be kept, e.g. a private window that blocks storage. */
  readonly durable: boolean
  load(): Promise<Change[]>
  save(changes: Change[]): Promise<void>
  /** Really removes everything stored, not just marks it deleted. */
  clear(): Promise<void>
  onRemote(cb: (changes: Change[]) => void, onClear: () => void): void
}

const DB = 'planner'
const STORE = 'records'

type Row = Change & { key: string }
const keyOf = (c: Change) => `${c.table}/${c.rec.id}`

/** Saves on this device in IndexedDB, and keeps other open tabs up to date. */
class LocalBackend implements Backend {
  readonly durable = true
  private channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB)

  constructor(private db: IDBDatabase) {}

  load() {
    return new Promise<Change[]>((ok, no) => {
      const q = this.db.transaction(STORE).objectStore(STORE).getAll()
      q.onsuccess = () => ok((q.result as Row[]).map(({ table, rec }) => ({ table, rec }) as Change))
      q.onerror = () => no(q.error)
    })
  }

  save(changes: Change[]) {
    return new Promise<void>((ok, no) => {
      const tx = this.db.transaction(STORE, 'readwrite')
      const os = tx.objectStore(STORE)
      for (const c of changes) os.put({ ...c, key: keyOf(c) })
      tx.oncomplete = () => {
        this.channel?.postMessage(changes)
        ok()
      }
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  }

  clear() {
    return new Promise<void>((ok, no) => {
      const tx = this.db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      tx.oncomplete = () => {
        this.channel?.postMessage('clear')
        ok()
      }
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  }

  onRemote(cb: (changes: Change[]) => void, onClear: () => void) {
    this.channel?.addEventListener('message', (e) => (e.data === 'clear' ? onClear() : cb(e.data as Change[])))
  }
}

class MemoryBackend implements Backend {
  readonly durable = false
  async load() { return [] }
  async save() {}
  async clear() {}
  onRemote() {}
}

export function openBackend(): Promise<Backend> {
  return new Promise((ok) => {
    const fallback = () => ok(new MemoryBackend())
    try {
      const q = indexedDB.open(DB, 1)
      q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'key' })
      q.onsuccess = () => ok(new LocalBackend(q.result))
      q.onerror = fallback
    } catch {
      fallback()
    }
  })
}
