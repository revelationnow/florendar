import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'

/* ---------- toast ---------- */
interface ToastMsg { id: number; text: string; undo?: () => void }
let showToast: (t: ToastMsg) => void = () => {}
let muted = false
/** Runs something without its messages. */
export function quietly(f: () => void) {
  muted = true
  try { f() } finally { muted = false }
}
export const toast = (text: string, undo?: () => void) => muted ? undefined : showToast({ id: Date.now() + Math.random(), text, undo })

export function Toaster() {
  const [t, set] = useState<ToastMsg | null>(null)
  showToast = set
  useEffect(() => {
    if (!t) return
    const k = setTimeout(() => set(null), t.undo ? 7000 : 3500)
    return () => clearTimeout(k)
  }, [t])
  return (
    <div className="toaster" role="status">
      {t && <div className="toast" key={t.id}><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo!(); set(null) }}>Undo</button>}</div>}
    </div>
  )
}

/* ---------- sheet: bottom sheet on phones, dialog on larger screens ---------- */
const open: (() => void)[] = []
/** For Android's back button. Returns false when no sheet was open. */
export const closeTopSheet = () => {
  const f = open.at(-1)
  f?.()
  return !!f
}

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const d = ref.current!
    const f = () => close.current()
    if (!d.open) d.showModal()
    open.push(f)
    return () => { open.splice(open.indexOf(f), 1) }
  }, [])
  const id = useId()
  // Outside the tile that opened it, so that a tile's own colors don't carry over.
  return createPortal(
    <dialog ref={ref} className={wide ? 'sheet wide' : 'sheet'} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onPointerDown={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-body">
        <header><h2 id={id}>{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

/* ---------- small parts ---------- */
export function IconButton({ icon, label, onClick, size, className = '' }: { icon: string; label: string; onClick: () => void; size?: number; className?: string }) {
  return <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} onClick={onClick}><Icon name={icon} size={size} /></button>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; name: ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={o.id} aria-pressed={o.id === value} aria-label={o.title} title={o.title} onClick={() => onChange(o.id)}>{o.name}</button>)}
    </div>
  )
}

export function Ring({ value, size = 34, stroke = 3, color, children }: { value: number; size?: number; stroke?: number; color: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity=".22" strokeWidth={stroke} />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      {children}
    </span>
  )
}

/** The drag handle of the Today tile a card is in, if it is in one. */
export const TileGrip = createContext<ReactNode>(null)

export function Card({ title, sub, action, className = '', children }: { title?: string; sub?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  const grip = useContext(TileGrip)
  return (
    <section className={`card ${className}`} aria-label={title}>
      {title && <header>{grip}<div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action}</header>}
      {children}
    </section>
  )
}

export const Empty = ({ icon, text, action }: { icon: string; text: string; action?: ReactNode }) =>
  <div className="empty"><Icon name={icon} size={24} /><p>{text}</p>{action}</div>

export function PageHead({ kicker, title, sub, children }: { kicker: string; title: string; sub?: string; children?: ReactNode }) {
  return <header className="page-head"><div><small>{kicker}</small><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="page-actions">{children}</div>}</header>
}

/** A number box that lets you clear and retype. Empty or invalid text is not reported. */
export function NumberInput({ value, onChange, min = 0, step, id }: { value: number; onChange: (n: number) => void; min?: number; step?: number; id?: string }) {
  const [text, set] = useState(String(value))
  useEffect(() => { if (Number(text) !== value) set(String(value)) }, [value]) // eslint-disable-line
  return <input id={id} type="number" inputMode="decimal" min={min} step={step ?? 'any'} value={text}
    onChange={(e) => { set(e.target.value); const n = Number(e.target.value); if (e.target.value !== '' && n >= min) onChange(n) }}
    onBlur={() => set(String(value))} />
}
