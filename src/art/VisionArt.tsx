export const ARTS = ['sunset', 'mountains', 'town', 'forest', 'beach', 'home'] as const

export function VisionArt({ art }: { art: string }) {
  const body = {
    sunset: <><rect width="120" height="100" fill="#f6b08c" /><circle cx="60" cy="56" r="17" fill="#fff0c4" /><path d="M0 62H120V100H0Z" fill="#c76f7c" /><path d="M44 68H76M48 75H72M53 82H67" stroke="#fff0c4" strokeWidth="2.500" /></>,
    mountains: <><rect width="120" height="100" fill="#c9dcea" /><path d="M0 80 34 34 58 66 82 26 120 78V100H0Z" fill="#6d86a6" /><path d="M34 34 44 47 34 50 26 45ZM82 26 94 43 82 47 72 42Z" fill="#fff" /><path d="M0 84Q60 70 120 86V100H0Z" fill="#47617c" /></>,
    town: <><rect width="120" height="100" fill="#a8dbe0" />{[['#f2c46d', 4, 40], ['#e8836b', 30, 30], ['#f4e6cf', 56, 44], ['#7db5a4', 80, 34]].map(([c, x, y]) => <g key={x}><path d={`M${x} ${y}l13-11 13 11v70h-26Z`} fill={String(c)} />{[0, 16, 32].map((d) => <path key={d} d={`M${+x + 5} ${+y + 8 + d}h5v8h-5ZM${+x + 16} ${+y + 8 + d}h5v8h-5Z`} fill="#46586e" />)}</g>)}</>,
    forest: <><rect width="120" height="100" fill="#d6e6c4" />{[12, 34, 58, 82, 106].map((x, i) => <path key={x} d={`M${x} ${20 + (i % 2) * 14} ${x + 17} 84H${x - 17}Z`} fill={i % 2 ? '#3f7a55' : '#5b9a68'} />)}<path d="M0 82H120V100H0Z" fill="#8a6f4d" /></>,
    beach: <><rect width="120" height="100" fill="#9fdcee" /><path d="M0 48H120V76H0Z" fill="#3f9fbd" /><path d="M0 72Q40 62 120 78V100H0Z" fill="#f3dca8" /><path d="M84 88V54M84 54C70 46 62 56 60 62H108C106 54 98 46 84 54Z" fill="#e2705c" stroke="#8a6040" strokeWidth="2" /></>,
    home: <><rect width="120" height="100" fill="#f0d9c4" /><path d="M20 92V50L60 20 100 50V92Z" fill="#fffaf0" /><path d="M12 54 60 16 108 54" stroke="#a65b48" strokeWidth="7" fill="none" /><path d="M52 92V66H68V92Z" fill="#5a8f7b" /><path d="M30 60H44V74H30ZM76 60H90V74H76Z" fill="#8cc4d8" /></>,
  }[art]
  return <svg viewBox="0 0 120 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{body}</svg>
}
