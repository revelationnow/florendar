import { memo } from 'react'

const LEAF = ['#f7a9c4', '#fbd9e4', '#6fb56f', '#fff4f2', '#f58fb1', '#4f9a5d', '#8fd083']

/** Grows with the level: more forks, then more blossom. Same level, same tree. */
export const Tree = memo(function Tree({ level, burst }: { level: number; burst: number }) {
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const depth = Math.min(7, 2 + Math.floor(level / 1.6))
  const wood: React.ReactNode[] = []
  const leaves: React.ReactNode[] = []
  const grow = (x: number, y: number, angle: number, len: number, left: number) => {
    const x2 = x + Math.sin(angle) * len
    const y2 = y - Math.cos(angle) * len
    wood.push(<path key={wood.length} d={`M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`} strokeWidth={Math.max(1.4, left * left * 0.42 + 1)} />)
    if (left <= 2) {
      const n = left ? 1 : 5
      for (let i = 0; i < n; i++)
        leaves.push(<ellipse key={leaves.length} cx={(x2 + (rnd() - 0.5) * 24).toFixed(1)} cy={(y2 + (rnd() - 0.5) * 22).toFixed(1)} rx={5 + rnd() * 3.500} ry={3.500 + rnd() * 2} fill={LEAF[Math.floor(rnd() * (level < 4 ? 7 : LEAF.length))]} transform={`rotate(${Math.floor(rnd() * 180)} ${x2.toFixed(1)} ${y2.toFixed(1)})`} />)
    }
    if (!left) return
    const forks = left > 3 && rnd() > 0.72 ? 3 : 2
    for (let i = 0; i < forks; i++) {
      const side = forks === 3 ? i - 1 : i ? 1 : -1
      grow(x2, y2, angle + side * (0.36 + rnd() * 0.24) + (angle > 1.3 ? 0.1 : 0), len * (0.74 + rnd() * 0.1), left - 1)
    }
  }
  const len = 26 + depth * 3.4
  grow(150, 232, 0.02, len, depth)
  return (
    <svg viewBox="0 0 300 262" className="tree" aria-hidden="true">
      <ellipse cx="150" cy="240" rx="136" ry="17" fill="#3f7a4a" opacity=".55" /><ellipse cx="150" cy="235" rx="112" ry="12" fill="#79bd74" />
      <g className="sway"><g stroke="#8a5b45" strokeLinecap="round">{wood}</g><g>{leaves}</g></g>
      {burst > 0 && <g key={burst}>{Array.from({ length: 16 }, (_, i) => <ellipse key={i} className="petal" cx={60 + ((i * 47) % 180)} cy={70 + ((i * 31) % 60)} rx="4.500" ry="3" fill={LEAF[i % 5]} style={{ animationDelay: `${i * 0.06}s` }} />)}</g>}
    </svg>
  )
})
