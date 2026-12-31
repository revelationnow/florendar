import { useEffect, useRef, useState } from 'react'
import { setValue } from '../data/actions'
import { addDays, fmt, type Day } from '../data/dates'
import { STARTERS } from '../data/seed'
import { activeHabits, valueOn } from '../data/stats'
import { getState, live, put, useDb } from '../data/store'
import type { WidgetId } from '../data/types'
import { Card, IconButton, toast } from '../ui/ui'
import { holdStill } from '../ui/hooks'
import { LinkHabit } from './garden'

const useWidgetHabit = (w: WidgetId) => activeHabits(useDb()).find((h) => h.widget === w)
const plant = (w: WidgetId) => {
  const old = live(getState(), 'habits').find((h) => h.widget === w)
  if (old) put('habits', { id: old.id, archived: false })
  else put('habits', { ...STARTERS.find((h) => h.widget === w)!, order: Date.now() })
}

export function WaterCard({ day }: { day: Day }) {
  const s = useDb()
  const h = useWidgetHabit('water')
  const [pour, setPour] = useState(0)
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!pour) return
    const k = setTimeout(() => setPour(0), 1500)
    return () => clearTimeout(k)
  }, [pour])
  if (!h) return <Card title="Drink water" className="water"><LinkHabit icon="droplets" text="Plant a water habit to fill the glass." onAdd={() => plant('water')} /></Card>
  const v = valueOn(s, h, day)
  const share = Math.min(1, v / h.target)
  const TOP = 66
  const BOTTOM = 206
  const y = BOTTOM - share * (BOTTOM - TOP - 8)
  const drag = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const sy = (e.clientY - r.top) * (230 / r.height)
    const next = Math.round(Math.max(0, Math.min(1, (BOTTOM - sy) / (BOTTOM - TOP - 8))) * h.target)
    if (next !== valueOn(getState(), h, day)) setValue(h, day, next)
  }
  return (
    <Card title={h.name} sub={<><b>{v} of {h.target}</b> {h.unit}</>} className="water">
      <svg ref={svg} viewBox="0 0 240 230" className="glass">
        <defs>
          <clipPath id="cup"><path d="M62 52H178L164 202Q163 210 155 210H85Q77 210 76 202Z" /></clipPath>
          <linearGradient id="wat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a9dcfa" /><stop offset="1" stopColor="#3d86c4" /></linearGradient>
        </defs>
        <g clipPath="url(#cup)">
          <g className="level" style={{ transform: `translateY(${y}px)` }}>
            <path className="wave" d="M-120 4Q-90-4-60 4T0 4 60 4 120 4 180 4 240 4 300 4V240H-120Z" fill="url(#wat)" />
            {v > 0 && <g className="ice" fill="#fff" fillOpacity=".5" stroke="#fff" strokeOpacity=".7"><rect x="90" y="-7" width="21" height="19" rx="4" transform="rotate(-12 100 2)" /><rect x="114" y="-9" width="20" height="19" rx="4" transform="rotate(9 124 0)" /><rect x="136" y="-6" width="18" height="17" rx="4" transform="rotate(-6 145 2)" /></g>}
            {pour > 0 && Array.from({ length: 12 }, (_, i) => <circle key={`${pour}-${i}`} className="bubble" cx={108 + ((i * 7) % 26)} cy={20 + ((i * 13) % 60)} r={1.500 + (i % 3)} fill="#fff" style={{ animationDelay: `${i * 0.07}s` }} />)}
          </g>
        </g>
        <path d="M62 52 76 202Q77 210 85 210H155Q163 210 164 202L178 52" fill="#fff" fillOpacity=".05" stroke="#fff" strokeOpacity=".5" strokeWidth="2.500" />
        <ellipse cx="120" cy="52" rx="58" ry="7" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2" />
        <path d="M76 72 84 180" stroke="#fff" strokeOpacity=".4" strokeWidth="5" strokeLinecap="round" />
        {[88, 112, 136, 160].map((t) => <path key={t} d={`M${171 - (t - 52) * 0.093} ${t}h-9`} stroke="#fff" strokeOpacity=".45" strokeWidth="2" />)}
        {pour > 0 && <g key={pour} className="pitcher"><rect x="118" y="26" width="5" height={Math.max(0, y - 22)} rx="2" fill="#a9dcfa" /><g transform="translate(160 22) rotate(-38)"><path d="M-24-14H22L17 26H-19Z" fill="#dcefff" fillOpacity=".5" stroke="#fff" strokeOpacity=".7" /><path d="M-21 6 20-2 17 26H-19Z" fill="#8cc4f2" /><path d="M22-8C40-8 38 18 19 18" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="4" /></g></g>}
        <g className="handle" style={{ transform: `translateY(${y}px)` }}><circle cx="198" r="11" fill="#fff" /><path d="m194-3 4-4 4 4M194 3l4 4 4-4" stroke="#2f5f86" strokeWidth="2" fill="none" /></g>
        <rect x="172" y="44" width="56" height="176" fill="transparent" ref={holdStill} className="grab" role="slider" tabIndex={0} aria-label={`${h.unit} of water`} aria-valuemin={0} aria-valuemax={h.target} aria-valuenow={v}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) }} onPointerMove={(e) => { if (e.buttons) drag(e) }}
          onKeyDown={(e) => { const d = /Up|Right/.test(e.key) ? 1 : /Down|Left/.test(e.key) ? -1 : 0; if (d) { e.preventDefault(); setValue(h, day, v + d) } }} />
      </svg>
      <div className="water-actions">
        <IconButton icon="minus" label="Take one back" onClick={() => setValue(h, day, v - 1)} />
        <button className="btn pour" onClick={() => { setValue(h, day, v + 1); setPour((p) => p + 1); if (v + 1 === h.target) toast('Glass full. +20 XP') }}>+ Pour a glass</button>
      </div>
    </Card>
  )
}

const MAX = 12
export function SleepCard({ day }: { day: Day }) {
  const s = useDb()
  const h = useWidgetHabit('sleep')
  const svg = useRef<SVGSVGElement>(null)
  if (!h) return <Card title="Sleep" className="sleep"><LinkHabit icon="moon" text="Plant a sleep habit to log your nights." onAdd={() => plant('sleep')} /></Card>
  const v = valueOn(s, h, day)
  const at = (hours: number, r = 90) => { const a = Math.PI * (1 - Math.min(MAX, hours) / MAX); return [130 + Math.cos(a) * r, 118 - Math.sin(a) * r] }
  const [mx, my] = at(v)
  const drag = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = (e.clientX - r.left) * (260 / r.width) - 130
    const y = 118 - (e.clientY - r.top) * (150 / r.height)
    const a = y < 0 ? (x < 0 ? Math.PI : 0) : Math.atan2(y, x)
    const next = Math.round((1 - a / Math.PI) * MAX * 2) / 2
    if (next !== valueOn(getState(), h, day)) setValue(h, day, next)
  }
  const short = h.target - v
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6))
  return (
    <Card title="Sleep" sub={!v ? 'How long last night?' : short > 0 ? `${short}h short of ${h.target}h` : 'Well rested'} className="sleep">
      <svg ref={svg} viewBox="0 0 260 150" className="arc" role="slider" tabIndex={0} aria-label="Hours slept" aria-valuemin={0} aria-valuemax={MAX} aria-valuenow={v}
        onKeyDown={(e) => { const d = /Up|Right/.test(e.key) ? 0.5 : /Down|Left/.test(e.key) ? -0.5 : 0; if (d) { e.preventDefault(); setValue(h, day, Math.min(MAX, v + d)) } }}>
        <defs><linearGradient id="arcg"><stop offset="0" stopColor="#a78bf0" /><stop offset="1" stopColor="#ffe3cf" /></linearGradient></defs>
        {[[20, 20], [60, 12], [230, 30], [246, 80], [14, 70], [180, 10]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.200" fill="#fff" opacity=".7" />)}
        <path d="M40 118A90 90 0 0 1 220 118" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="9" strokeLinecap="round" />
        {v > 0 && <path d={`M40 118A90 90 0 0 1 ${mx} ${my}`} fill="none" stroke="url(#arcg)" strokeWidth="9" strokeLinecap="round" />}
        {Array.from({ length: 13 }, (_, i) => { const [x, y] = at(i, 74); return <circle key={i} cx={x} cy={y} r={i === h.target ? 2.400 : 1.100} fill="#fff" opacity=".6" /> })}
        <g ref={holdStill} className="moon-handle" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) }} onPointerMove={(e) => { if (e.buttons) drag(e) }}>
          <circle cx={mx} cy={my} r="36" fill="transparent" /><circle cx={mx} cy={my} r="26" fill="#fff" opacity=".13" /><circle cx={mx} cy={my} r="15" fill="#fdf8ee" /><circle cx={mx - 4} cy={my - 4} r="3" fill="#e4dccb" /><circle cx={mx + 5} cy={my + 4} r="4" fill="#e9e2d2" />
        </g>
        <text x="130" y="112" textAnchor="middle" className="arc-num">{Math.floor(v)}<tspan>h</tspan>{v % 1 ? <>{' 30'}<tspan>m</tspan></> : null}</text>
        <text x="130" y="134" textAnchor="middle" className="arc-hint">Drag the moon</text>
      </svg>
      <div className="nights">{week.map((d) => { const n = valueOn(s, h, d); return <div key={d} title={`${fmt(d, { weekday: 'long' })}: ${n || 'no'} hours`} className={d === day ? 'now' : ''}><i><b style={{ height: `${Math.min(1, n / h.target) * 100}%` }} /></i>{fmt(d, { weekday: 'narrow' })}</div> })}</div>
    </Card>
  )
}

const IN = 4
const OUT = 6
export function BreatheCard({ day }: { day: Day }) {
  const h = useWidgetHabit('breathe')
  const [min, setMin] = useState(1)
  const [start, setStart] = useState<number | null>(null)
  const [t, setT] = useState(0)
  useEffect(() => {
    if (start == null) return
    const tick = () => {
      const e = (Date.now() - start) / 1000
      if (e < min * 60) return setT(e)
      setStart(null)
      setT(0)
      if (h) { setValue(h, day, valueOn(getState(), h, day) + min); toast(`${min} min added to ${h.name}`) } else toast('Nicely done')
    }
    const k = setInterval(tick, 200)
    return () => clearInterval(k)
  }, [start]) // eslint-disable-line
  useEffect(() => {
    const begin = () => setStart((was) => was ?? Date.now())
    addEventListener('florendar:breathe', begin)
    return () => removeEventListener('florendar:breathe', begin)
  }, [])
  const on = start != null
  const inhale = t % (IN + OUT) < IN
  const left = Math.ceil(min * 60 - t)
  return (
    <Card title="Breathe" sub={on ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'A minute is enough'} className="breathe">
      <button className={`lotus ${on ? (inhale ? 'in' : 'out') : ''}`} onClick={() => { setT(0); setStart(on ? null : Date.now()) }} aria-label={on ? 'Stop breathing exercise' : 'Begin breathing exercise'}>
        <span className="petals" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ transform: `rotate(${i * 45}deg) translateY(-32%)` }} />)}</span>
        <span className="lotus-text">{on ? (inhale ? 'Breathe in' : 'Breathe out') : 'Begin'}</span>
      </button>
      <div className="minutes" role="group" aria-label="Length">{[1, 3, 5, 10].map((m) => <button key={m} aria-pressed={m === min} disabled={on} onClick={() => setMin(m)}>{m} min</button>)}</div>
    </Card>
  )
}
