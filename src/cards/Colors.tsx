import { setSettings, settingsOf, useDb } from '../data/store'
import type { Scheme } from '../data/types'
import { DEFAULT_SCHEME, SCHEMES, schemeVars, wasAdjusted } from '../ui/theme'
import { Card } from '../ui/ui'

const PARTS: { id: keyof Scheme; name: string }[] = [
  { id: 'bg', name: 'Background' }, { id: 'card', name: 'Tiles' }, { id: 'ink', name: 'Text' }, { id: 'accent', name: 'Buttons' }, { id: 'warm', name: 'Highlights' },
]
const same = (a: Scheme, b: Scheme) => PARTS.every((p) => a[p.id].toLowerCase() === b[p.id].toLowerCase())

export function ColorsCard() {
  const f = settingsOf(useDb())
  const now = f.scheme ?? DEFAULT_SCHEME
  return (
    <Card title="Colors" sub="Start from a scheme, then change any part of it">
      <div className="schemes">
        {SCHEMES.map((s) => {
          const v = schemeVars(s.colors)
          return (
            <button key={s.id} aria-pressed={same(now, s.colors)} onClick={() => setSettings({ scheme: s.id === SCHEMES[0].id ? null : s.colors })}>
              <span className="scheme-art" aria-hidden="true" style={{ background: v['--bg'] }}>{[v['--accent'], v['--warm']].map((c) => <i key={c} style={{ background: v['--card'] }}><u style={{ background: v['--page-ink'], width: '80%' }} /><u style={{ background: v['--page-soft'], width: '55%' }} /><u style={{ background: c, width: '70%' }} /></i>)}</span>
              {s.name}
            </button>
          )
        })}
      </div>
      <div className="pickers">{PARTS.map((p) => <label key={p.id}><input type="color" value={now[p.id]} onChange={(e) => setSettings({ scheme: { ...now, [p.id]: e.target.value } })} />{p.name}</label>)}</div>
      {wasAdjusted(now) && <p className="hint" role="status">A few of these are shown slightly lighter or darker than you picked, so that text stays easy to read.</p>}
      <p className="hint">Single tiles can have their own color too: tap the handle beside its title on the Today page. Habits, notes and buckets have theirs in their own forms.</p>
    </Card>
  )
}
