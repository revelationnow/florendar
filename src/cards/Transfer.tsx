import { useEffect, useRef, useState } from 'react'
import encodeQR from 'qr'
import { backupText, photoCount, restoreText } from '../data/backup'
import { beam, Catcher, pack, unpack, type Beam } from '../data/beam'
import { Icon } from '../ui/icons'
import { Choice, Sheet, toast } from '../ui/ui'

/** Bytes per code and codes per second. Denser codes are quicker but ask more of the camera. */
const SPEEDS = { quick: { size: 480, rate: 9 }, easy: { size: 200, rate: 7 } }
type Speed = keyof typeof SPEEDS
const TOO_MUCH = 600_000

export function Transfer({ onClose }: { onClose: () => void }) {
  const [way, setWay] = useState<'send' | 'receive' | null>(null)
  if (way === 'send') return <Send onClose={onClose} />
  if (way === 'receive') return <Receive onClose={onClose} />
  return (
    <Sheet title="Move to another device" onClose={onClose}>
      <p className="mb">Open the planner on both devices. One shows moving QR codes and the other watches with its camera. Nothing goes over the internet.</p>
      <div className="ways">
        <button onClick={() => setWay('send')}><Icon name="qr" size={26} /><span><strong>Send from this device</strong><small>Shows the codes here</small></span></button>
        <button onClick={() => setWay('receive')}><Icon name="scan" size={26} /><span><strong>Receive on this device</strong><small>Uses this device's camera</small></span></button>
      </div>
      <p className="hint"><b>Only text is transferred, not photos.</b> To copy photos as well, use a backup from Settings.</p>
      <p className="hint">The two are merged, and the newer version of each item is kept. To bring both up to date, do it once in each direction.</p>
    </Sheet>
  )
}

function Send({ onClose }: { onClose: () => void }) {
  const [speed, setSpeed] = useState<Speed>('quick')
  const [data, setData] = useState<Uint8Array | null>(null)
  const [failed, setFailed] = useState(false)
  const [n, setN] = useState(0)
  const [on, setOn] = useState<Beam | null>(null)
  const photos = photoCount()
  useEffect(() => { pack(backupText(false)).then(setData, () => setFailed(true)) }, [])
  useEffect(() => { if (data) { setOn(beam(data, SPEEDS[speed].size)); setN(0) } }, [data, speed])
  useEffect(() => {
    if (!on || on.count === 1) return
    const k = setInterval(() => setN((x) => (x + 1) % 65_536), 1000 / SPEEDS[speed].rate)
    return () => clearInterval(k)
  }, [on, speed])
  // Keeps the screen from dimming while the other device is still reading.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let gone = false
    navigator.wakeLock?.request('screen').then((l) => { if (gone) void l.release(); else lock = l }).catch(() => {})
    return () => { gone = true; void lock?.release() }
  }, [])
  if (failed || (data && data.length > TOO_MUCH)) return <Sheet title="Send" onClose={onClose}><p>{failed ? "This browser can't make the codes." : 'There is too much here to send as codes.'} Use a backup file instead.</p></Sheet>
  const seconds = on ? Math.ceil((on.count * 1.35) / SPEEDS[speed].rate) : 0
  return (
    <Sheet title="Send" onClose={onClose}>
      <p>On the other device open Settings, choose <b>Move to another device</b>, then <b>Receive on this device</b>, and point its camera here.</p>
      {on ? <div className="qr" role="img" aria-label="Moving QR code" dangerouslySetInnerHTML={{ __html: encodeQR(on.code(n), 'svg', { ecc: 'low', encoding: 'alphanumeric', border: 1 }) }} /> : <div className="qr" />}
      <Choice label="Code size" value={speed} onChange={setSpeed} options={[{ id: 'quick', name: 'Quick' }, { id: 'easy', name: 'Easier to read' }]} />
      <p className="hint">{on && `Takes about ${seconds < 90 ? `${Math.max(3, seconds)} seconds` : `${Math.round(seconds / 60)} minutes`}. Turn the brightness up if it's slow.`}{photos > 0 && ` ${photos === 1 ? 'Your photo' : `Your ${photos} photos`} on the vision board won't be copied. Use a backup for ${photos === 1 ? 'it' : 'them'}.`} These codes hold everything in your planner, so don't let anyone else film them.</p>
    </Sheet>
  )
}

interface Detector { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
/** The browser's own reader when it has one, otherwise one in the app. */
async function makeReader(): Promise<(v: HTMLVideoElement) => Promise<string | null>> {
  const Native = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector
  if (Native && (await Native.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) {
    const d = new Native({ formats: ['qr_code'] })
    return async (v) => (await d.detect(v))[0]?.rawValue ?? null
  }
  const { default: jsQR } = await import('jsqr')
  const c = document.createElement('canvas')
  const g = c.getContext('2d', { willReadFrequently: true })!
  return async (v) => {
    const side = Math.min(v.videoWidth, v.videoHeight)
    c.width = c.height = Math.min(720, side)
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, c.width, c.height)
    return jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })?.data || null
  }
}

function Receive({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [got, setGot] = useState({ have: 0, count: 0 })
  const [hint, setHint] = useState('Point the camera at the codes on the other device.')
  const [back, setBack] = useState(true)
  const [many, setMany] = useState(false)
  const done = useRef(onClose)
  done.current = onClose
  useEffect(() => {
    let stream: MediaStream | undefined
    let over = false
    const catcher = new Catcher()
    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none')
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: back ? 'environment' : 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      if (over) { stream.getTracks().forEach((t) => t.stop()); return }
      const v = video.current!
      v.srcObject = stream
      await v.play()
      void navigator.mediaDevices.enumerateDevices().then((d) => { if (!over) setMany(d.filter((x) => x.kind === 'videoinput').length > 1) })
      const read = await makeReader()
      while (!over) {
        const text = v.readyState >= 2 ? await read(v).catch(() => null) : null
        if (over) return
        if (text) {
          const what = catcher.add(text)
          if (what === 'foreign') setHint("That's a QR code, but not one from the planner.")
          else if (what === 'newer') setHint('The other device has a newer planner. Update this one first.')
          else if (what === 'broken') setHint('Something was misread. Keep pointing, it starts again by itself.')
          else setHint(catcher.count > 1 ? 'Hold steady until the bar is full.' : 'Got it.')
          if (what === 'new') setGot({ have: catcher.have, count: catcher.count })
          if (catcher.result) {
            const records = restoreText(await unpack(catcher.result))
            navigator.vibrate?.(60)
            toast(`Received and merged, ${records.toLocaleString()} records`)
            done.current()
            return
          }
        }
        await new Promise((r) => setTimeout(r, 15))
      }
    }
    run().catch((e: Error) => {
      if (over) return
      setProblem(e.name === 'NotAllowedError' ? "The planner isn't allowed to use the camera here. Allow it for the planner in your browser or phone settings and try again, or use a backup file."
        : e.name === 'NotFoundError' || e.message === 'none' ? "There's no camera to use here. A backup file works instead." : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : `That didn't work. ${e.message}`)
    })
    return () => { over = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [back])
  return (
    <Sheet title="Receive" onClose={onClose}>
      {problem ? <p role="alert">{problem}</p> : <>
        <p>On the other device open Settings, choose <b>Move to another device</b>, then <b>Send from this device</b>.</p>
        <div className="scan"><video ref={video} muted playsInline /></div>
        <span className="bar" role="progressbar" aria-label="Received" aria-valuenow={got.count ? Math.round((got.have / got.count) * 100) : 0}><i style={{ width: `${got.count ? (got.have / got.count) * 100 : 0}%` }} /></span>
        <p className="hint" aria-live="polite">{hint}</p>
        {many && <button className="btn" onClick={() => setBack(!back)}>Use the other camera</button>}
      </>}
    </Sheet>
  )
}
