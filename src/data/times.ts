import { addDays, type Day } from './dates'

/** What a sentence says about the clock. Minutes are counted from midnight. */
export interface Times { start: number | null; minutes: number | null; day: Day | null; deadline: boolean }

type Part = 'morning' | 'afternoon' | 'evening' | 'night'
interface Clock { h: number; m: number; half: 'am' | 'pm' | null; exact: boolean; sure: boolean }

const HOURS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const H = `(?:\\d{1,2}|${HOURS.join('|')})`
const HALF = '(?:[ap]\\.m\\.|[ap]m)'
const T = `(?:(?:half|quarter)\\s+(?:past|to)\\s+${H}(?:\\s?${HALF})?|${H}(?:[:.][0-5]\\d)?\\s?${HALF}|\\d{1,2}:[0-5]\\d|${H}(?:\\s?o.?clock)?|noon|midday|midnight)`
const DATE_WORD = '(?:today|tonight|tomorrow|tmrw?|(?:this|next|every|each|on)\\s|(?:sun|mon|tues|wednes|thurs|fri|satur)days?)'
/** A bare number counts as an hour only where the sentence goes on like this: "at 5", "from 5 to 9 on friday". */
const AFTER_HOUR = `(?=\\s*(?:$|[,;!?)]|\\.\\s|(?:${DATE_WORD}|in the|at|for|with|and|until|till|to|by|remind)))`
const DASH = '(?:\\s*[-–—]\\s*|\\s+(?:to|till?|until|through|thru)\\s+)'
const COUNTED = /\b(?:pages?|chapters?|parts?|steps?|levels?|items?|questions?|exercises?|rooms?|sections?|units?|weeks?|days?|lessons?|episodes?|score|vols?|ages?|aged|nos?\.?|sizes?)\s*$/i
const PART_START: Record<Part, number> = { morning: 9 * 60, afternoon: 14 * 60, evening: 18 * 60, night: 20 * 60 }

const hour = (t: string) => (HOURS.indexOf(t.toLowerCase()) + 1) || Number(t)

function clock(text: string): Clock | null {
  const t = text.toLowerCase().trim()
  if (t === 'midnight') return { h: 0, m: 0, half: null, exact: true, sure: true }
  if (t === 'noon' || t === 'midday') return { h: 12, m: 0, half: null, exact: true, sure: true }
  const half = /a\.?m\.?$/.test(t) ? 'am' : /p\.?m\.?$/.test(t) ? 'pm' : null
  const near = t.match(new RegExp(`^(half|quarter)\\s+(past|to)\\s+(${H})`))
  if (near) {
    const at = hour(near[3]) * 60 + (near[2] === 'to' ? -1 : 1) * (near[1] === 'half' ? 30 : 15)
    const h = Math.floor(at / 60)
    return hour(near[3]) > 12 || hour(near[3]) < 1 ? null : { h: h || 12, m: at - h * 60, half, exact: false, sure: true }
  }
  const p = t.match(new RegExp(`^(${H})(?:[:.](\\d\\d))?`))!
  const h = hour(p[1])
  if (h > 23 || (half && (h < 1 || h > 12)) || (!half && !p[2] && (h < 1 || h > 12))) return null
  return { h, m: Number(p[2] ?? 0), half, exact: !half && (h > 12 || h === 0 || /^0\d/.test(p[1])), sure: !!half || !!p[2] || /clock/.test(t) }
}

/** Every time of day the words could mean, the likeliest first: 5 is the afternoon and 9 the morning. */
function options(c: Clock, part: Part | null): number[] {
  if (c.exact) return [c.h * 60 + c.m]
  const am = (c.h % 12) * 60 + c.m
  const pm = am + 720
  if (c.half) return [c.half === 'am' ? am : pm]
  if (part) return [part === 'morning' || (part === 'night' && (c.h === 12 || c.h < 5)) ? am : pm]
  return c.h < 8 || c.h === 12 ? [pm, am] : [am, pm]
}

/** The likeliest start and length. When only one end has am or pm, the shorter stretch wins: 10 to 2pm starts in the morning. */
function stretch(a: Clock, b: Clock, part: Part | null): { start: number; minutes: number } | null {
  if (a.exact !== b.exact && !a.half && !b.half && (a.h > 12 || b.h > 12)) { a = { ...a, exact: true }; b = { ...b, exact: true } }
  const free = !a.half && !a.exact && !!(b.half || b.exact)
  const starts = options(a, free ? null : part)
  const all = (free ? starts : starts.slice(0, 1)).flatMap((start) => options(b, null).map((end) => ({ start, minutes: (end - start + 1440) % 1440 })))
  return all.filter((x) => x.minutes > 0).sort((x, y) => x.minutes - y.minutes)[0] ?? null
}

/**
 * Finds clock times and lengths wherever they stand in the sentence, and returns what is left of it.
 * Runs after repeats and reminders, and before dates.
 */
export function readTimes(text: string, now: Day, minute = 0): Times & { rest: string } {
  let rest = text
  const out: Times = { start: null, minutes: null, day: null, deadline: false }
  /** Like `take` in parse.ts, but `use` may return words to leave behind. */
  const take = (body: string, use: (m: RegExpMatchArray) => boolean | string | void): boolean => {
    for (const m of rest.matchAll(new RegExp(`\\s${body}(?=\\s|[,;!?)]|\\.\\s)`, 'gi'))) {
      const keep = use(m)
      if (keep === false) continue
      rest = `${rest.slice(0, m.index)} ${keep || ''} ${rest.slice(m.index + m[0].length)}`
      return true
    }
    return false
  }
  const before = (m: RegExpMatchArray) => rest.slice(0, m.index)
  const bareHourFits = (m: RegExpMatchArray) => new RegExp(`^${AFTER_HOUR}`, 'i').test(rest.slice(m.index! + m[0].length).trimEnd()) && !COUNTED.test(before(m))

  /* "in 2 hours" is a moment, not a length */
  take('in\\s+(\\d{1,3}|an?|half an|one|two|three|four|five|six)\\s*(minutes?|mins?|hours?|hrs?)', (m) => {
    const n = /half/i.test(m[1]) ? 0.5 : /^an?$/i.test(m[1]) ? 1 : hour(m[1])
    const at = minute + Math.round(n * (/^h/i.test(m[2]) ? 60 : 1))
    out.start = at % 1440
    out.day = addDays(now, Math.floor(at / 1440))
  })

  /* lengths */
  const lead = '((?:for|lasting|lasts|takes?|taking)\\s+(?:about\\s+|around\\s+)?|(?:an?|the|my|our)\\s+)?'
  const N = '(\\d{1,3}(?:[.,]\\d+)?|half an|an?|one|two|three|four|five|six|seven|eight|nine|ten)'
  const length = (m: RegExpMatchArray, minutes: number) => {
    const told = /^(?:for|last|tak)/i.test(m[1] ?? '')
    if (minutes <= 0 || minutes > 1440 || (!told && minutes >= 720)) return false
    if (!told && (/(?:every|each|per|in|within|under|after|first|last|next|\d|to|-)\s*$/i.test(before(m)) || /^\s+(?:before|after|ago|early|late|later|from)\b/i.test(rest.slice(m.index! + m[0].length)))) return false
    out.minutes = Math.round(minutes)
    // "a 4 hour workshop" stays whole in the title.
    return m[1] && !told ? m[0].trim() : undefined
  }
  const amount = (t: string) => (/half/i.test(t) ? 0.5 : /^an?$/i.test(t) ? 1 : HOURS.includes(t.toLowerCase()) ? hour(t) : Number(t.replace(',', '.')))
  void (take(`${lead}(\\d{1,2}|an?|one|two|three|four|five|six)\\s*-?(?:h|hrs?|hours?)(?:\\s+and)?\\s*(?:(\\d{1,2})\\s*(?:m|mins?|minutes?)?|(a\\s+half))(?:\\s+long)?`, (m) => length(m, amount(m[2]) * 60 + (m[4] ? 30 : Number(m[3]))))
    || take(`${lead}(\\d{1,2}|one|two|three|four|five|six)\\s+and\\s+a\\s+half\\s+hours?(?:\\s+long)?`, (m) => length(m, amount(m[2]) * 60 + 30))
    || take(`${lead}${N}[\\s-]*(hours?|hrs?|h|minutes?|mins?|m)(?:\\s+long)?`, (m) => {
      const told = /^(?:for|last|tak)/i.test(m[1] ?? '')
      if (!told && (m[3].toLowerCase() === 'm' || /^an?$/i.test(m[2]))) return false
      return length(m, amount(m[2]) * (/^h/i.test(m[3]) ? 60 : 1))
    }))

  /* parts of the day: a time of their own, or a hint for "at 8" */
  let part: Part | null = null
  const setPart = (w: string) => { part = (/^night|tonight/i.test(w) ? 'night' : w.toLowerCase()) as Part }
  const P = '(morning|afternoon|evening|night)'
  void (take(`(today|tomorrow|tmrw?|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|yesterday)\\s+${P}`, (m) => { setPart(m[2]); return m[1] })
    || take(`this\\s+${P}`, (m) => { setPart(m[1]); return 'today' })
    || take(`in\\s+the\\s+${P}`, (m) => { setPart(m[1]) })
    || take('tonight', () => { setPart('night'); return 'today' })
    || (/\d/.test(rest) && take('at\\s+night', () => { setPart('night') })))

  /* "from 5pm to 9pm", "5-9pm", "between 5 and 9" */
  const span = (m: RegExpMatchArray, a: string, b: string, led: boolean): boolean | void => {
    const from = clock(a)
    const to = clock(b)
    if (!from || !to) return false
    if (!from.sure && !to.sure) {
      if (!led && !(/^\d+$/.test(a) && /^\d+$/.test(b))) return false
      const next = new RegExp(`(?:^|\\s)${DATE_WORD}`, 'i')
      const alone = !led && !next.test(before(m).trim().split(' ').at(-1) ?? '') && !next.test(rest.slice(m.index! + m[0].length).trim().split(' ')[0] + ' ')
      if (alone || (!bareHourFits(m) && !(led && !before(m).trim()))) return false
    }
    const s = stretch(from, to, part)
    if (!s) return false
    out.start = s.start
    out.minutes = s.minutes
  }
  const joins = '(?:(?:,|and|it|which|that|it.s|is|runs?|running|happening|on)\\s+)*'
  const found = out.start != null
    || take(`${joins}between\\s+(${T})\\s+(?:and|to|-)\\s+(${T})`, (m) => span(m, m[1], m[2], true))
    || take(`${joins}(from\\s+|at\\s+|@\\s*|start(?:s|ing)?\\s+(?:at\\s+|from\\s+)?)?(${T})${DASH}(${T})`, (m) => span(m, m[2], m[3], !!m[1]))

  if (!found) {
    /* the two ends can stand apart: "until 9pm go to the fair, starting at 5" */
    let end: Clock | null = null
    let endWords = ''
    const one = (m: RegExpMatchArray, t: string, bare: boolean): Clock | false => { const c = clock(t); return c && (c.sure || (bare && bareHourFits(m))) ? c : false }
    const link = '(?:(?:,|and|it|which|that)\\s+)*'
    take(`${link}(?:until|till?|end(?:s|ing)?(?:\\s+(?:at|by|around))?|finish(?:es|ing)?(?:\\s+(?:at|by|around))?|over\\s+(?:at|by))\\s+(${T})`, (m) => { const c = one(m, m[1], true); if (!c) return false; end = c; endWords = m[0].trim() })
    let start: Clock | null = null
    void (take(`${link}(?:by|before|due(?:\\s+(?:at|by))?)\\s+(${T})`, (m) => { const c = one(m, m[1], false); if (!c) return false; start = c; out.deadline = true })
      || take(`${link}(?:at\\s+|@\\s*|from\\s+|(?:start|begin)(?:s|ning|ing)?\\s+(?:at\\s+|from\\s+)?|around\\s+|about\\s+)(${T})`, (m) => { if (/from/i.test(m[0]) && /^\s*(?:to|-|–)\s*\d+(?:st|nd|rd|th)?\s+[a-z]{3}/i.test(rest.slice(m.index! + m[0].length))) return false; const c = one(m, m[1], true); if (!c) return false; start = c })
      || take(`(${T})`, (m) => { const c = one(m, m[1], false); if (!c) return false; start = c }))
    if (start && !end && !out.deadline) take(`(?:to|through|-|–|—)\\s+(${T})`, (m) => { const c = one(m, m[1], false); if (!c) return false; end = c })
    if (start && end) {
      const s = stretch(start, end, part)
      if (s) { out.start = s.start; out.minutes = s.minutes }
    } else if (start) out.start = options(start, part)[0]
    else if (end && out.minutes) out.start = (options(end, part)[0] - out.minutes + 1440) % 1440
    // Only an end is not enough to plan with, so it stays readable in the title.
    else if (end) rest = `${rest.trimEnd()} ${endWords} `
  }
  if (out.start == null && part) out.start = PART_START[part]
  return { ...out, rest }
}

export const toTime = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
