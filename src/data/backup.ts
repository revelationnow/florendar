import { Capacitor } from '@capacitor/core'
import { today } from './dates'
import { applyChanges, getState } from './store'
import { TABLES, type Change } from './types'

const hasPhoto = (c: { table: string; rec: unknown }) => c.table === 'visions' && !!(c.rec as { image: string | null }).image
export const photoCount = () => Object.values(getState().visions).filter((v) => v.image && !v.deleted).length

/** Without photos, their whole records are left out, so that merging can't wipe the pictures on the other device. */
export function backupText(photos = true) {
  const s = getState()
  const records = TABLES.flatMap((table) => Object.values(s[table]).map((rec) => ({ table, rec }))).filter((c) => photos || !hasPhoto(c))
  return JSON.stringify({ app: 'planner', version: 1, savedAt: new Date().toISOString(), records })
}

/** Merges a backup into what is here: the newer copy of each record is kept. */
export function restoreText(text: string): number {
  let data: { app?: string; version?: number; records?: unknown }
  try { data = JSON.parse(text) } catch { throw new Error("That isn't a planner backup.") }
  if (data?.app !== 'planner' || !Array.isArray(data.records)) throw new Error("That isn't a planner backup.")
  if (data.version !== 1) throw new Error('That backup was made by a newer version of the app.')
  const ok = (data.records as Change[]).filter((c) =>
    c && TABLES.includes(c.table) && typeof c.rec?.id === 'string' && typeof c.rec.updatedAt === 'number')
  applyChanges(ok)
  return ok.length
}

interface Downloads { save: (f: { filename: string; data: Blob }) => Promise<unknown> }
/** The claude.ai preview can't download by itself and asks the page around it instead. */
export const previewDownloads = async (): Promise<Downloads | null> =>
  (await (globalThis as { claude?: { use: (n: string) => Promise<unknown> } }).claude?.use('downloads') ?? null) as Downloads | null

/** Browsers download a file. On Android the share sheet opens, so it can go to Drive, Files or mail. */
export async function saveBackup(preview?: Downloads | null) {
  const name = `florendar-backup-${today()}.json`
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: name, data: backupText(), directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [uri] })
    return
  }
  const file = new Blob([backupText()], { type: 'application/json' })
  if (preview) { await preview.save({ filename: name, data: file }); return }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
