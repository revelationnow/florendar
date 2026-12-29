/** Days are local-calendar strings, "2026-12-25". They sort and compare as text. */
export type Day = string

const pad = (n: number) => String(n).padStart(2, '0')

export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const fromDay = (s: Day): Date => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const today = (): Day => toDay(new Date())

export const addDays = (s: Day, n: number): Day => {
  const d = fromDay(s)
  d.setDate(d.getDate() + n)
  return toDay(d)
}

export const addMonths = (month: string, n: number): string => {
  const [y, m] = month.split('-').map(Number)
  return toDay(new Date(y, m - 1 + n, 1)).slice(0, 7)
}

export const weekday = (s: Day) => fromDay(s).getDay()

/** First day of the week that holds `s`. weekStart: 0 Sunday, 1 Monday. */
export const startOfWeek = (s: Day, weekStart: number): Day => addDays(s, -((weekday(s) - weekStart + 7) % 7))

export const daysBetween = (a: Day, b: Day) =>
  Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000)

export const fmt = (s: Day, o: Intl.DateTimeFormatOptions) => fromDay(s).toLocaleDateString(undefined, o)
export const fmtLong = (s: Day) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' })
export const fmtShort = (s: Day) => fmt(s, { day: 'numeric', month: 'short' })
export const fmtMonth = (m: string) => fmt(`${m}-01`, { month: 'long', year: 'numeric' })

/** "12 to 18 January", in the reader's own order. */
export const fmtRange = (a: Day, b: Day) =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).formatRange(fromDay(a), fromDay(b))

export const relDay = (s: Day, now: Day = today()) => {
  const n = daysBetween(now, s)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n > 1 && n < 7) return fmt(s, { weekday: 'long' })
  return fmtShort(s)
}

export const fmtTime = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** "5:00 PM to 9:00 PM", or just the start when there is no length. */
export const timeSpan = (t: string, minutes: number | null) => {
  if (!minutes) return fmtTime(t)
  const [h, m] = t.split(':').map(Number)
  const end = (h * 60 + m + minutes) % 1440
  return `${fmtTime(t)} to ${fmtTime(`${Math.floor(end / 60)}:${end % 60}`)}`
}

export const fmtMinutes = (n: number) => {
  const h = Math.floor(n / 60)
  const m = Math.round(n % 60)
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}
