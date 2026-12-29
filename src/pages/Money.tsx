import { useState } from 'react'
import { EXPENSES, INCOMES } from '../data/areas'
import { removeWithUndo } from '../data/actions'
import { addMonths, fmtMonth, relDay, type Day } from '../data/dates'
import { live, put, settingsOf, useDb } from '../data/store'
import type { State, Txn } from '../data/types'
import { Icon } from '../ui/icons'
import { Card, Choice, Empty, Field, IconButton, NumberInput, PageHead, Sheet } from '../ui/ui'

export const money = (n: number, currency: string, round = false) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, ...(round ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {}) }).format(n)

export function monthTotals(s: State, month: string) {
  const list = live(s, 'txns').filter((t) => t.day.startsWith(month)).sort((a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt)
  const cat = new Map<string, number>()
  let spent = 0
  let earned = 0
  for (const t of list) {
    if (t.kind === 'income') { earned += t.amount; continue }
    spent += t.amount
    cat.set(t.category, (cat.get(t.category) ?? 0) + t.amount)
  }
  return { list, spent, earned, byCategory: [...cat] }
}

export function MoneyPage({ day }: { day: Day }) {
  const s = useDb()
  const cur = settingsOf(s).currency
  const [month, setMonth] = useState(day.slice(0, 7))
  const [open, setOpen] = useState<Txn | 'new' | null>(null)
  const [budgets, setBudgets] = useState(false)
  const t = monthTotals(s, month)
  const limits = new Map(live(s, 'budgets').filter((b) => b.limit > 0).map((b) => [b.id, b.limit]))
  const spent = new Map(t.byCategory)
  const cats = [...new Set([...limits.keys(), ...spent.keys()])].sort((a, b) => (spent.get(b) ?? 0) - (spent.get(a) ?? 0))
  const most = Math.max(1, ...spent.values())
  const kept = t.earned - t.spent
  return (
    <div className="page">
      <PageHead kicker="Money" title={fmtMonth(month)}><IconButton icon="left" label="Previous month" onClick={() => setMonth(addMonths(month, -1))} /><IconButton icon="right" label="Next month" onClick={() => setMonth(addMonths(month, 1))} /><button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus" />Add</button></PageHead>
      <div className="figures card"><div><small>In</small><b>{money(t.earned, cur)}</b></div><div><small>Out</small><b>{money(t.spent, cur)}</b></div><div><small>{kept < 0 ? 'Over by' : 'Left'}</small><b className={kept < 0 ? 'over' : 'kept'}>{money(Math.abs(kept), cur)}</b></div></div>
      <div className="split even">
        <Card title="Where it goes" action={<button className="link" onClick={() => setBudgets(true)}>Set budgets</button>}>
          {cats.length ? <ul className="cats big-cats">{cats.map((c) => {
            const n = spent.get(c) ?? 0
            const lim = limits.get(c)
            const over = lim != null && n > lim
            return <li key={c}><span>{c}</span><b className={over ? 'over' : ''}>{money(n, cur)}{lim != null && <small> of {money(lim, cur, true)}</small>}</b><i><em className={over ? 'over' : ''} style={{ width: `${Math.min(100, (n / (lim ?? most)) * 100)}%` }} /></i></li>
          })}</ul> : <Empty icon="wallet" text="Nothing spent this month." />}
        </Card>
        <Card title="Everything">
          {t.list.length ? <ul className="txns">{t.list.map((x) => <li key={x.id}><button onClick={() => setOpen(x)}><span><strong>{x.note || x.category}</strong><small>{relDay(x.day, day)}, {x.category}</small></span><b className={x.kind === 'income' ? 'kept' : ''}>{x.kind === 'income' ? '+' : ''}{money(x.amount, cur)}</b></button></li>)}</ul> : <Empty icon="wallet" text="Add what you spend and earn, and it adds up here." action={<button className="btn" onClick={() => setOpen('new')}>Add the first</button>} />}
        </Card>
      </div>
      {open && <TxnForm txn={open === 'new' ? undefined : open} day={day} onClose={() => setOpen(null)} />}
      {budgets && <Sheet title="Monthly budgets" onClose={() => setBudgets(false)}><p className="hint">Leave a category at 0 for no limit.</p><div className="budget-grid">{EXPENSES.map((c) => <Field key={c} label={c}><NumberInput value={limits.get(c) ?? 0} onChange={(limit) => put('budgets', { id: c, limit, deleted: false })} /></Field>)}</div></Sheet>}
    </div>
  )
}

export function TxnForm({ txn, day, onClose }: { txn?: Txn; day: Day; onClose: () => void }) {
  const [f, set] = useState({ kind: txn?.kind ?? ('expense' as Txn['kind']), amount: txn ? String(txn.amount) : '', category: txn?.category ?? 'Groceries', note: txn?.note ?? '', day: txn?.day ?? day })
  const n = Number(f.amount)
  return (
    <Sheet title={txn ? 'Edit' : 'Money in or out'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (n > 0 && f.day) { put('txns', { ...f, id: txn?.id, amount: n, note: f.note.trim() }); onClose() } }}>
        <Choice label="Kind" value={f.kind} onChange={(kind) => set({ ...f, kind, category: kind === 'income' ? 'Salary' : 'Groceries' })} options={[{ id: 'expense', name: 'Spent' }, { id: 'income', name: 'Earned' }]} />
        <div className="row"><Field label="Amount"><input type="number" inputMode="decimal" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} autoFocus={!txn} /></Field><Field label="Day"><input type="date" required value={f.day} onChange={(e) => set({ ...f, day: e.target.value })} /></Field></div>
        <Field label="Category"><select value={f.category} onChange={(e) => set({ ...f, category: e.target.value })}>{(f.kind === 'income' ? INCOMES : EXPENSES).map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Note"><input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} maxLength={80} /></Field>
        <div className="form-end">{txn && <button type="button" className="btn danger" onClick={() => { removeWithUndo('txns', txn.id, txn.note || txn.category); onClose() }}>Delete</button>}<button className="btn primary" disabled={!(n > 0)}>Save</button></div>
      </form>
    </Sheet>
  )
}
