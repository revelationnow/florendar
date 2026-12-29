import { useState } from 'react'
import { removeWithUndo } from '../data/actions'
import { today, type Day } from '../data/dates'
import { live, put, settingsOf, useDb } from '../data/store'
import type { Book } from '../data/types'
import { Icon } from '../ui/icons'
import { Choice, Empty, Field, NumberInput, PageHead, Ring, Sheet } from '../ui/ui'

const SPINES = ['#7b2f4b', '#2f4f8a', '#ece3d2', '#b04532', '#d09a3c', '#2b2f3a', '#8fc3ae', '#2f5a3f', '#9a86cf', '#7ea4c9', '#1f6d6a', '#e0a3a0']
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 140 }
const hash = (t: string) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

export function Spine({ b, onClick }: { b: Book; onClick: () => void }) {
  const n = hash(b.title)
  return <button className="spine" title={`${b.title}, ${b.author}`} onClick={onClick} style={{ background: b.color, color: light(b.color) ? '#1f1c26' : '#ffffff', height: `${82 + (n % 18)}%`, width: 27 + (n % 10) }}><span>{b.title}</span></button>
}

const GROUPS: { id: Book['status']; name: string }[] = [{ id: 'reading', name: 'Reading now' }, { id: 'want', name: 'Want to read' }, { id: 'finished', name: 'Finished' }]

export function LibraryPage({ day }: { day: Day }) {
  const s = useDb()
  const [open, setOpen] = useState<Book | 'new' | null>(null)
  const books = live(s, 'books')
  const year = day.slice(0, 4)
  const n = books.filter((b) => b.status === 'finished' && b.finishedOn?.startsWith(year)).length
  const goal = settingsOf(s).booksPerYear
  return (
    <div className="page">
      <PageHead kicker="Library" title="Your shelves" sub={`${n} of ${goal} books finished in ${year}`}><Ring value={goal ? n / goal : 0} color="#ffd08a" size={46} stroke={4}><b>{n}</b></Ring><button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus" />Add a book</button></PageHead>
      {!books.length && <div className="card"><Empty icon="book" text="An empty shelf is a nice problem to have." action={<button className="btn" onClick={() => setOpen('new')}>Add your first book</button>} /></div>}
      {GROUPS.map((g) => {
        const list = books.filter((b) => b.status === g.id).sort((a, b) => (b.finishedOn ?? '').localeCompare(a.finishedOn ?? '') || b.createdAt - a.createdAt)
        return list.length > 0 && <section key={g.id} className="book-group"><h2>{g.name}</h2><div className="books">{list.map((b) => (
          <button key={b.id} className="book" onClick={() => setOpen(b)}>
            <span className="cover" style={{ background: b.color, color: light(b.color) ? '#1f1c26' : '#ffffff' }}><b>{b.title}</b><i>{b.author}</i></span>
            {b.status === 'reading' && b.pages > 0 && <><span className="bar"><i style={{ width: `${Math.min(100, (b.page / b.pages) * 100)}%` }} /></span><small>Page {b.page} of {b.pages}</small></>}
            {b.status === 'finished' && b.rating > 0 && <small aria-label={`${b.rating} out of 5`}>{'★'.repeat(b.rating)}<s>{'★'.repeat(5 - b.rating)}</s></small>}
          </button>))}</div></section>
      })}
      {open && <BookForm book={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </div>
  )
}

export function BookForm({ book, onClose }: { book?: Book; onClose: () => void }) {
  const [f, set] = useState(() => book ?? ({ title: '', author: '', status: 'reading', color: SPINES[Math.floor(Math.random() * SPINES.length)], pages: 0, page: 0, rating: 0, finishedOn: null } as Omit<Book, 'id' | 'createdAt' | 'updatedAt'>))
  const up = (p: Partial<Book>) => set((x) => ({ ...x, ...p }))
  return (
    <Sheet title={book ? 'Edit book' : 'Add a book'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (f.title.trim()) { put('books', { ...f, id: book?.id, title: f.title.trim(), author: f.author.trim(), finishedOn: f.status === 'finished' ? f.finishedOn ?? today() : null }); onClose() } }}>
        <Field label="Title"><input value={f.title} onChange={(e) => up({ title: e.target.value })} required maxLength={120} autoFocus={!book} /></Field>
        <Field label="Author"><input value={f.author} onChange={(e) => up({ author: e.target.value })} maxLength={80} /></Field>
        <div className="field"><span>Shelf</span><Choice label="Shelf" value={f.status} onChange={(status) => up({ status })} options={GROUPS} /></div>
        {f.status === 'reading' && <div className="row"><Field label="On page"><NumberInput value={f.page} onChange={(page) => up({ page: Math.round(page) })} /></Field><Field label="Pages in total"><NumberInput value={f.pages} onChange={(pages) => up({ pages: Math.round(pages) })} /></Field></div>}
        {f.status === 'finished' && <><Field label="Finished on"><input type="date" value={f.finishedOn ?? today()} max={today()} onChange={(e) => up({ finishedOn: e.target.value || null })} /></Field><div className="field"><span>Rating</span><Choice label="Rating" value={f.rating} onChange={(rating) => up({ rating })} options={[0, 1, 2, 3, 4, 5].map((n) => ({ id: n, name: n ? `${n}★` : 'None' }))} /></div></>}
        <div className="field"><span>Cover color</span><div className="swatches">{SPINES.map((c) => <button type="button" key={c} aria-label={c} aria-pressed={c === f.color} style={{ background: c }} onClick={() => up({ color: c })} />)}</div></div>
        <div className="form-end">{book && <button type="button" className="btn danger" onClick={() => { removeWithUndo('books', book.id, book.title); onClose() }}>Delete</button>}<button className="btn primary" disabled={!f.title.trim()}>Save</button></div>
      </form>
    </Sheet>
  )
}
