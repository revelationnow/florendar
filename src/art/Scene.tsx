import { memo } from 'react'
import type { SceneId } from '../data/types'

export const sceneFor = (hour: number): SceneId =>
  hour >= 5 && hour < 9 ? 'dawn' : hour >= 9 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night'

const pine = (x: number, y: number, s: number) => (
  <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-46 10-28H5L15-13H8L19 2H-19L-8-13H-15L-5-28H-10ZM-2 2H2V9H-2Z" />
)
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 379) % 1200, (i * 83) % 215, 0.6 + ((i * 7) % 5) * 0.28])
const TUFTS = Array.from({ length: 34 }, (_, i) => [(i * 211) % 1200, 352 + ((i * 47) % 62)])
const sky = (n: number) => ({ stopColor: `var(--s${n})` })

/** The colours are CSS variables on .scene-dawn/day/dusk/night, so changing the time of day fades. */
export const Scene = memo(function Scene({ scene }: { scene: SceneId }) {
  return (
    <svg className={`scene scene-${scene}`} viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={sky(1)} /><stop offset=".45" style={sky(2)} /><stop offset=".75" style={sky(3)} />
        </linearGradient>
        <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={sky(4)} /><stop offset="1" style={sky(5)} /></linearGradient>
        <linearGradient id="near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--near1)' }} /><stop offset="1" style={{ stopColor: 'var(--near2)' }} /></linearGradient>
        <linearGradient id="aur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fe0c8" stopOpacity="0" /><stop offset=".6" stopColor="#5fd8d0" stopOpacity=".38" /><stop offset="1" stopColor="#8a7bff" stopOpacity="0" /></linearGradient>
        <radialGradient id="glow"><stop offset="0" stopColor="#ffd98a" stopOpacity=".85" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#sky)" />
      <g className="only-night">
        {STARS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" className={i % 4 ? '' : 'twinkle'} style={{ animationDelay: `${-i % 5}s` }} opacity=".8" />)}
        <path className="aurora" fill="url(#aur)" d="M-120 60C200 10 420 130 640 70S1040 40 1400 90V190C1080 130 860 210 640 160S200 120-120 190Z" />
      </g>
      <g className="sun"><circle r="120" fill="url(#glow)" /><g className="rays">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M-5 0 0-330 5 0Z" fill="#fff3c4" opacity=".12" transform={`rotate(${i * 30})`} />)}</g><circle r="30" fill="#fff0b8" /></g>
      <g className="moon"><circle r="80" fill="url(#glow)" opacity=".28" /><circle r="27" fill="#fdf8e8" /><circle cx="-8" cy="-6" r="5" fill="#e8e0cc" /><circle cx="8" cy="7" r="7" fill="#ece5d2" /><circle cx="9" cy="-11" r="3" fill="#e8e0cc" /></g>
      <g className="clouds" fill="var(--cloud)">
        <path className="drift" d="M520 150a22 22 0 0 1 20-28 34 34 0 0 1 62-10 27 27 0 0 1 40 14 20 20 0 0 1 8 24Z" />
        <path className="drift slow" d="M70 190a18 18 0 0 1 16-22 28 28 0 0 1 50-8 22 22 0 0 1 34 11 16 16 0 0 1 6 19Z" opacity=".75" />
        <path className="drift slow" d="M930 110a14 14 0 0 1 12-17 22 22 0 0 1 40-6 17 17 0 0 1 27 9 12 12 0 0 1 4 14Z" opacity=".6" />
      </g>
      <g className="only-light">
        <path d="M690 118q6-6 10 0q4-6 10 0M722 104q5-5 8 0q3-5 8 0M664 100q4-4 7 0q3-4 7 0" stroke="#5a3f5c" strokeWidth="1.800" fill="none" opacity=".6" />
        <g className="balloon"><path d="M0-34C22-34 26-10 0 14-26-10-22-34 0-34Z" fill="#f6e7cf" /><path d="M0-34C9-28 9-8 0 14-9-8-9-28 0-34Z" fill="#e2705c" /><path d="M-15-27C-24-18-16-2 0 14-10-4-14-16-15-27ZM15-27C24-18 16-2 0 14 10-4 14-16 15-27Z" fill="#5aa79b" /><path d="M-4 15-3 22M4 15 3 22" stroke="#7a5638" /><rect x="-5" y="22" width="10" height="7" rx="1.500" fill="#8a6040" /></g>
      </g>
      <path d="M0 262C140 222 260 212 420 238S700 268 880 230 1100 214 1200 236V300H0Z" fill="var(--far)" />
      <rect y="258" width="1200" height="90" fill="url(#lake)" />
      <g className="glint" fill="#fff" opacity=".5">{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={-28 + i * 3} y={264 + i * 8} width={56 - i * 6} height="2.200" rx="1" />)}</g>
      <g className="boat"><path d="M0-26V-4H-15ZM3-22V-4H14Z" fill="#fbf3e4" /><path d="M-17-1H17L11 7H-11Z" fill="#a65b48" /></g>
      <path d="M0 292C160 268 250 284 380 310S640 352 800 316 1050 268 1200 284V420H0Z" fill="var(--mid)" />
      <g fill="var(--tree)">{[[30, 290, 1], [66, 286, 1.25], [100, 284, 0.9], [232, 286, 1.1], [268, 290, 0.85], [905, 298, 0.95], [940, 292, 1.2], [972, 288, 0.9], [1096, 280, 1.1], [1132, 281, 1.35], [1170, 283, 1]].map(([x, y, s]) => pine(x, y, s))}</g>
      <g transform="translate(1036 286)">
        <circle className="only-dark" cy="-14" r="74" fill="url(#glow)" opacity=".7" />
        <path d="M12-46V-34H20V-40" fill="none" stroke="var(--tree)" strokeWidth="6" />
        <g className="smoke" fill="#fff"><circle cx="17" cy="-54" r="3.500" /><circle cx="21" cy="-64" r="4.500" /><circle cx="18" cy="-76" r="5.500" /></g>
        <path d="M-22-20H22V4H-22Z" fill="#4a3040" /><path d="M-30-18 0-44 30-18Z" fill="#2f2032" />
        <rect x="-14" y="-13" width="10" height="9" fill="#ffd27a" /><rect x="5" y="-13" width="9" height="17" rx="1" fill="#f0a85a" />
      </g>
      <path d="M0 340C200 314 420 352 640 356S1020 320 1200 334V420H0Z" fill="url(#near)" />
      <g stroke="var(--tuft)" strokeWidth="1.600" fill="none" opacity=".55">{TUFTS.map(([x, y], i) => <path key={i} d={`M${x} ${y}q-3-7-6-9M${x + 2} ${y}q0-8 1-12M${x + 4} ${y}q3-7 7-8`} />)}</g>
      <g className="only-dark">{Array.from({ length: 12 }, (_, i) => <circle key={i} className="firefly" cx={60 + ((i * 197) % 1100)} cy={270 + ((i * 53) % 110)} r="2.400" fill="#ffe28a" style={{ animationDelay: `${-i * 0.7}s` }} />)}
        {[[420, 120], [500, 190], [330, 170], [655, 84], [880, 176]].map(([x, y], i) => <g key={i} className="lantern" style={{ animationDelay: `${-i * 2}s` }}><circle cx={x} cy={y} r="17" fill="url(#glow)" opacity=".5" /><path d={`M${x - 5} ${y - 6}h10l1.500 10h-13Z`} fill="#ffbe6b" /></g>)}</g>
    </svg>
  )
})
