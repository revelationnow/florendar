/** The few Google Drive calls sync needs, all inside the app's hidden folder. */
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

export interface DriveFile { id: string; name: string; md5Checksum: string; createdTime: string }
export class DriveError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}
const FIELDS = 'id,name,md5Checksum,createdTime'

export class Drive {
  constructor(private token: string) {}

  private async call(url: string, init: RequestInit = {}) {
    const r = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(60_000), headers: { ...init.headers, Authorization: `Bearer ${this.token}` } })
    if (!r.ok) {
      const body = await r.json().catch(() => null) as { error?: { message?: string } } | null
      throw new DriveError(r.status, body?.error?.message ?? `Google Drive answered ${r.status}`)
    }
    return r
  }

  async email(): Promise<string> {
    const r = await (await this.call(`${API}/about?fields=user(emailAddress)`)).json() as { user?: { emailAddress?: string } }
    return r.user?.emailAddress ?? ''
  }

  async list(): Promise<DriveFile[]> {
    const out: DriveFile[] = []
    let next = ''
    do {
      const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: `nextPageToken,files(${FIELDS})`, ...(next && { pageToken: next }) })
      const r = await (await this.call(`${API}/files?${q}`)).json() as { files: DriveFile[]; nextPageToken?: string }
      out.push(...r.files)
      next = r.nextPageToken ?? ''
    } while (next)
    return out
  }

  async read(id: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.call(`${API}/files/${encodeURIComponent(id)}?alt=media`)).arrayBuffer())
  }

  async create(name: string, body: Uint8Array): Promise<DriveFile> {
    const edge = `planner-${crypto.randomUUID()}`
    const part = (type: string) => `--${edge}\r\nContent-Type: ${type}\r\n\r\n`
    const data = new Blob([part('application/json; charset=UTF-8'), JSON.stringify({ name, parents: ['appDataFolder'] }), '\r\n', part('application/octet-stream'), body as BlobPart, `\r\n--${edge}--`])
    return (await this.call(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', body: data, headers: { 'Content-Type': `multipart/related; boundary=${edge}` } })).json()
  }

  async replace(id: string, body: Uint8Array): Promise<DriveFile> {
    return (await this.call(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', body: body as BodyInit, headers: { 'Content-Type': 'application/octet-stream' } })).json()
  }

  async remove(id: string) {
    try { await this.call(`${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' }) } catch (e) { if (!(e instanceof DriveError && e.status === 404)) throw e }
  }
}
