/**
 * Moves data between two devices as a run of QR codes, with no network in between.
 * The data is cut into blocks. The first codes carry one block each; after that every code carries a mix of
 * blocks, so the camera can miss any of them and still finish. The other device needs only about as many codes as there are blocks.
 */
const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'
const HEAD = 14
const VERSION = 1

/** Base45, the alphabet QR codes store most tightly as text (RFC 9285). */
export function toText(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 2) {
    const two = i + 1 < b.length
    let n = two ? b[i] * 256 + b[i + 1] : b[i]
    for (let k = two ? 3 : 2; k; k--) { s += ABC[n % 45]; n = Math.floor(n / 45) }
  }
  return s
}
export function fromText(s: string): Uint8Array | null {
  const out: number[] = []
  for (let i = 0; i < s.length; i += 3) {
    const v = [...s.slice(i, i + 3)].map((c) => ABC.indexOf(c))
    if (v.length < 2 || v.includes(-1)) return null
    const n = v[0] + v[1] * 45 + (v[2] ?? 0) * 2025
    if (v.length === 3) { if (n > 65535) return null; out.push(n >> 8, n & 255) } else { if (n > 255) return null; out.push(n) }
  }
  return Uint8Array.from(out)
}

function crc32(b: Uint8Array) {
  let c = ~0
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0) }
  return ~c >>> 0
}

/** Which blocks code number `n` carries. Both sides work it out the same way. */
function blocksIn(n: number, count: number): number[] {
  if (n < count) return [n]
  let x = (n * 2654435761 + 40503) >>> 0
  const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32 }
  for (let i = 0; i < 4; i++) next()
  const share = Math.min(0.5, (3 * Math.log(count + 1)) / count)
  const picked = Array.from({ length: count }, (_, i) => i).filter(() => next() < share)
  return picked.length ? picked : [n % count]
}

export interface Beam { count: number; code: (n: number) => string }

export function beam(data: Uint8Array, size: number): Beam {
  const count = Math.max(1, Math.ceil(data.length / size))
  const id = crc32(data)
  return {
    count,
    code(n) {
      const f = new Uint8Array(HEAD + size)
      const v = new DataView(f.buffer)
      v.setUint8(0, 0x50); v.setUint8(1, VERSION); v.setUint32(2, id); v.setUint32(6, data.length); v.setUint16(10, size); v.setUint16(12, n)
      for (const i of blocksIn(n, count)) for (let k = 0; k < size; k++) f[HEAD + k] ^= data[i * size + k] ?? 0
      return toText(f)
    },
  }
}

/** Collects codes in any order. `add` says what the code was; `result` is there once `have` reaches `count`. */
export class Catcher {
  count = 0
  have = 0
  result: Uint8Array | null = null
  private id = -1
  private length = 0
  private size = 0
  private seen = new Set<number>()
  /** Solved like a set of equations: rows[i] is the one that starts with block i. */
  private rows: ({ mask: Uint32Array; data: Uint8Array } | undefined)[] = []

  add(text: string): 'foreign' | 'newer' | 'known' | 'new' | 'broken' {
    const f = fromText(text)
    if (!f || f.length <= HEAD || f[0] !== 0x50) return 'foreign'
    if (f[1] !== VERSION) return 'newer'
    const v = new DataView(f.buffer)
    const id = v.getUint32(2)
    const length = v.getUint32(6)
    const size = v.getUint16(10)
    const n = v.getUint16(12)
    if (!size || f.length !== HEAD + size || !length || length > 8e6) return 'foreign'
    if (id !== this.id || size !== this.size || length !== this.length) {
      this.id = id; this.length = length; this.size = size; this.count = Math.ceil(length / size)
      this.have = 0; this.rows = []; this.seen.clear(); this.result = null
    }
    if (this.result || this.seen.has(n)) return 'known'
    this.seen.add(n)
    const mask = new Uint32Array(Math.ceil(this.count / 32))
    for (const i of blocksIn(n, this.count)) mask[i >> 5] |= 1 << (i & 31)
    const data = f.slice(HEAD)
    for (let i = 0; i < this.count; i++) {
      if (!(mask[i >> 5] & (1 << (i & 31)))) continue
      const row = this.rows[i]
      if (!row) { this.rows[i] = { mask, data }; this.have++; return this.have === this.count ? this.finish() : 'new' }
      row.mask.forEach((m, k) => { mask[k] ^= m })
      for (let k = 0; k < size; k++) data[k] ^= row.data[k]
    }
    return 'known'
  }

  private finish() {
    const out = new Uint8Array(this.count * this.size)
    for (let i = this.count - 1; i >= 0; i--) {
      const { mask, data } = this.rows[i]!
      for (let j = i + 1; j < this.count; j++) if (mask[j >> 5] & (1 << (j & 31))) for (let k = 0; k < this.size; k++) data[k] ^= out[j * this.size + k]
      out.set(data, i * this.size)
    }
    const all = out.slice(0, this.length)
    if (crc32(all) !== this.id) { this.id = -1; return 'broken' as const }
    this.result = all
    return 'new' as const
  }
}

const through = async (b: Uint8Array, by: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(by as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer())
export const pack = (text: string) => through(new TextEncoder().encode(text), new CompressionStream('gzip'))
export const unpack = async (b: Uint8Array) => new TextDecoder().decode(await through(b, new DecompressionStream('gzip')))
