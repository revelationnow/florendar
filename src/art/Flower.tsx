import type { FlowerKind } from '../data/types'

const around = (n: number, f: (deg: number, i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => f((360 / n) * i, i))

/** Head is drawn around (0,0) and sways as one piece. */
function Head({ kind, c }: { kind: FlowerKind; c: string }) {
  const pale = `color-mix(in srgb, ${c} 62%, white)`
  const deep = `color-mix(in srgb, ${c} 78%, #40204a)`
  switch (kind) {
    case 'daisy':
      return <>{around(10, (a) => <ellipse key={a} rx="3.6" ry="9" cy="-9" fill={a % 72 ? c : pale} transform={`rotate(${a})`} />)}<circle r="5" fill="#ffd873" /><circle r="2.6" fill="#e9a545" /></>
    case 'cosmos':
      return <>{around(8, (a) => <path key={a} d="M0 0C-7-6-6-17-2-18L0-16.500 2-18C6-17 7-6 0 0Z" fill={a % 90 ? c : pale} transform={`rotate(${a})`} />)}<circle r="4" fill="#ffd873" /></>
    case 'pansy':
      return <>{around(5, (a, i) => <circle key={a} r="7.500" cy="-7.500" fill={i % 2 ? c : pale} transform={`rotate(${a})`} />)}{around(5, (a) => <ellipse key={a} rx="1.400" ry="4" cy="-5" fill={deep} transform={`rotate(${a})`} />)}<circle r="2.800" fill="#ffe08a" /></>
    case 'poppy':
      return <>{around(4, (a, i) => <ellipse key={a} rx="9" ry="9.500" cy="-6.500" fill={i % 2 ? pale : c} transform={`rotate(${a + 20})`} />)}<circle r="4.200" fill="#3b2b3f" /><circle r="1.800" fill="#c9d59a" /></>
    case 'tulip':
      return <><path d="M-10-12C-9-6-3-14 0-19 3-14 9-6 10-12 13 2 7 9 0 9S-13 2-10-12Z" fill={c} /><path d="M0-19C6-12 6 2 0 9-6 2-6-12 0-19Z" fill={pale} /></>
    case 'lupine':
      return <>{Array.from({ length: 9 }, (_, i) => <g key={i} transform={`translate(0 ${6 - i * 4.4}) scale(${1 - i * 0.085})`}><ellipse cx="-4" rx="4.500" ry="3.200" fill={c} /><ellipse cx="4" rx="4.500" ry="3.200" fill={pale} /></g>)}</>
    case 'foxglove':
      return <>{Array.from({ length: 7 }, (_, i) => <g key={i} transform={`translate(${i % 2 ? 3.4 : -3.4} ${6 - i * 5}) scale(${1 - i * 0.1}) rotate(${i % 2 ? -28 : 28})`}><path d="M-3-4C-3 0-6 4-5 5L5 5C6 4 3 0 3-4 2-6-2-6-3-4Z" fill={i % 3 ? c : pale} /><ellipse cy="4.600" rx="3.400" ry="1.200" fill={deep} /></g>)}</>
    case 'bluebell':
      return <>{[[-8, -2, 14], [0, -10, 0], [8, -2, -14]].map(([x, y, r]) => <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}><path d="M0-7C-6-6-5 2-7 5L-3.500 3.500 0 6 3.500 3.500 7 5C5 2 6-6 0-7Z" fill={x ? c : pale} /></g>)}<path d="M-8-9Q0-22 8-9" stroke="#5d9b73" strokeWidth="1.600" fill="none" /></>
  }
}

/** progress 0 is a closed bud, 1 is in full bloom. Drawn in a 44 x 92 box with the stem rooted at the bottom. */
export function Flower({ kind, color, progress, sway = 0 }: { kind: FlowerKind; color: string; progress: number; sway?: number }) {
  const open = progress >= 1
  const h = open ? 58 : 26 + progress * 16
  const top = 92 - h
  return (
    <svg className="flower" viewBox="0 0 44 92" aria-hidden="true" style={{ animationDelay: `${-sway}s` }}>
      <path d={`M22 92Q${20 + (sway % 3)} ${92 - h / 2} 22 ${top}`} stroke="#4f9a6d" strokeWidth="2.200" fill="none" strokeLinecap="round" />
      <path d={`M22 82C12 82 8 74 7 68 16 68 21 74 22 82Z`} fill="#5fae7c" />
      <path d={`M22 78C32 78 36 70 37 64 28 64 23 70 22 78Z`} fill="#438a61" />
      {open ? (
        <g transform={`translate(22 ${top})`}><g className="bloom"><Head kind={kind} c={color} /></g></g>
      ) : (
        <g transform={`translate(22 ${top}) scale(${0.8 + progress * 0.5})`}>
          <path d="M0-11C5-6 5 1 0 3-5 1-5-6 0-11Z" fill={color} opacity={0.35 + progress * 0.6} />
          <path d="M0-5C5-3 5 3 0 5-5 3-5-3 0-5Z" fill="#5fae7c" />
        </g>
      )}
    </svg>
  )
}

export function MiniBloom({ color }: { color: string }) {
  return <svg viewBox="-8 -8 16 16" width="13" height="13" aria-hidden="true">{around(5, (a) => <circle key={a} r="3.300" cy="-3.600" fill={color} transform={`rotate(${a})`} />)}<circle r="2" fill="#fff4cf" /></svg>
}
