import { useEffect, useState, useSyncExternalStore } from 'react'
import { today } from '../data/dates'

/** The current day and minute; moves on by itself at midnight and when the app is reopened. */
export function useNow() {
  const read = () => { const d = new Date(); return `${today()} ${d.getHours() * 60 + d.getMinutes()}` }
  const [v, set] = useState(read)
  useEffect(() => {
    const f = () => set(read())
    const k = setInterval(f, 15_000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(k); document.removeEventListener('visibilitychange', f) }
  }, [])
  const [day, m] = v.split(' ')
  return { day, minute: Number(m), hour: Math.floor(Number(m) / 60) }
}

/**
 * For a handle drawn inside an SVG: keeps a finger on it from scrolling the page. Browsers ignore
 * `touch-action` on the parts of an SVG, and React's own touch listeners aren't allowed to stop a scroll.
 */
export const holdStill = (el: Element | null) => {
  if (!el) return
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
  el.addEventListener('touchstart', stop, { passive: false })
  return () => el.removeEventListener('touchstart', stop)
}

export const go = (page: string) => { location.hash = page }
export const usePage = () => useSyncExternalStore(
  (f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) },
  () => location.hash.slice(1) || 'today',
)
