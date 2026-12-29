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

export const go = (page: string) => { location.hash = page }
export const usePage = () => useSyncExternalStore(
  (f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) },
  () => location.hash.slice(1) || 'today',
)
