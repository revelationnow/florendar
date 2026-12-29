import { EXPENSES } from './areas'
import { addDays, toDay, weekday, type Day } from './dates'
import { firstDay } from './repeat'
import { readTimes, toTime } from './times'
import type { Priority, Repeat } from './types'

const NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WD = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:days?)?'
const PLURAL = '(?:sun|mon|tues|wednes|thurs|fri|satur)days'
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, other: 2, second: 2, third: 3 }
const NUM = '(\\d{1,3}|a|an|one|two|three|four|five|six|seven|ten)'
const num = (t: string) => WORDS[t.toLowerCase()] ?? Number(t)
const dayIndex = (t: string) => NAMES.findIndex((n) => n.startsWith(t.toLowerCase().slice(0, 3)))

export interface Draft {
  title: string
  day: Day | null
  time: string | null
  minutes: number | null
  due: Day | null
  priority: Priority
  tags: string[]
  /** As typed, or the full name of a bucket that already exists. */
  bucket: string | null
  repeat: Repeat | null
  remind: number | null
  steps: string[]
}

/**
 * "Pay rent every month on the 1st !high #bills /Home" and the like. Works on this device, no service involved.
 * What it doesn't recognise stays in the title, and the form shows what it understood before anything is saved.
 */
export function parseTask(text: string, now: Day, opts: { buckets?: string[]; minute?: number; day?: Day | null } = {}): Draft {
  let rest = ` ${text.trim().replace(/\s+/g, ' ')} `
  const out: Draft = { title: '', day: null, time: null, minutes: null, due: null, priority: 0, tags: [], bucket: null, repeat: null, remind: null, steps: [] }
  /** Runs `use` on the first match; the matched words leave the title unless it returns false. */
  const take = (re: RegExp, use: (m: RegExpMatchArray) => boolean | void): boolean => {
    const m = rest.match(re)
    if (!m || use(m) === false) return false
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index! + m[0].length)}`
    return true
  }
  const re = (body: string) => new RegExp(`\\s${body}(?=\\s|[,;!?)]|\\.\\s)`, 'i')

  /* marks */
  while (take(/\s#([\p{L}\p{N}][\p{L}\p{N}_-]*)/u, (m) => { const t = m[1].toLowerCase(); if (/^\d+$/.test(t)) return false; if (!out.tags.includes(t)) out.tags.push(t) })) { /* every tag */ }
  const known = [...(opts.buckets ?? [])].sort((a, b) => b.length - a.length)
  for (const name of known) {
    const at = rest.toLowerCase().search(new RegExp(`\\s[/@]${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s)`))
    if (at >= 0) { out.bucket = name; rest = `${rest.slice(0, at)} ${rest.slice(at + 2 + name.length)}`; break }
  }
  if (!out.bucket) take(/\s[/@](\p{L}[\p{L}\p{N}_-]*)(?=\s)/u, (m) => { out.bucket = known.find((b) => b.toLowerCase().startsWith(m[1].toLowerCase())) ?? m[1] })
  const level = (p: Priority) => { out.priority = p }
  take(/\s(?:!(high|medium|med|low)|p([1-3])|(!{1,3})|(high|medium|low) priority|(urgent))(?=\s)/i, (m) => {
    const w = (m[1] ?? m[4] ?? '').toLowerCase()
    if (m[5] || w === 'high' || m[2] === '1' || m[3] === '!!!') level(3)
    else if (w.startsWith('med') || m[2] === '2' || m[3] === '!!') level(2)
    else level(1)
  })

  /* dates */
  const dated = (d: number, month: string, year?: string): Day | null => {
    const mi = MONTHS.indexOf(month.toLowerCase().slice(0, 3))
    const at = (y: number) => new Date(y, mi, d)
    const y = year ? +year : +now.slice(0, 4)
    if (d < 1 || (at(y).getDate() !== d && at(y + 1).getDate() !== d)) return null
    return !year && toDay(at(y)) < now ? toDay(at(y + 1)) : toDay(at(y))
  }
  /** `lead` is a regex for words that must come first ("by"), or empty for a plain date. */
  const takeDate = (lead: string, set: (d: Day) => void): boolean => {
    const on = lead ? `${lead}\\s+` : '(?:on\\s+|starting\\s+)?'
    const use = (d: Day | null) => { if (!d) return false; set(d) }
    return take(re(`${on}(?:the\\s+)?day after tomorrow`), () => use(addDays(now, 2)))
      || take(re(`${on}${NUM}\\s+(day|week)s?\\s+from\\s+(?:now|today)`), (m) => use(addDays(now, num(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))))
      || take(re(`${on}(today|tonight|tomm?orr?ow|tmrw?)`), (m) => use(/^to[dn]/i.test(m[1]) ? now : addDays(now, 1)))
      || take(re(`${on}(\\d{4})-(\\d{2})-(\\d{2})`), (m) => use(toDay(new Date(+m[1], +m[2] - 1, +m[3])) === `${m[1]}-${m[2]}-${m[3]}` ? `${m[1]}-${m[2]}-${m[3]}` : null))
      || take(re(`${on}(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(${MON})(?:\\s+(20\\d\\d))?`), (m) => use(dated(+m[1], m[2], m[3])))
      || take(re(`${on}(${MON})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?`), (m) => use(dated(+m[2], m[1], m[3])))
      || take(re(`${on}(?:in\\s+)${NUM}\\s+(day|week|month)s?`), (m) => { const n = num(m[1]); if (/^m/i.test(m[2])) { const d = new Date(+now.slice(0, 4), +now.slice(5, 7) - 1 + n, 1); const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(+now.slice(8), end)); return use(toDay(d)) } return use(addDays(now, n * (/^w/i.test(m[2]) ? 7 : 1))) })
      || take(re(`${on}(?:this\\s+|the\\s+)?weekend`), () => use(addDays(now, weekday(now) === 0 ? 0 : 6 - weekday(now))))
      || take(re(`${on}next\\s+week`), () => use(addDays(now, ((1 - weekday(now) + 7) % 7) || 7)))
      || take(re(`${on}next\\s+month`), () => use(toDay(new Date(+now.slice(0, 4), +now.slice(5, 7), 1))))
      || (lead ? take(re(`${on}(?:the\\s+)?end of (?:the\\s+)?month`), () => use(toDay(new Date(+now.slice(0, 4), +now.slice(5, 7), 0)))) : false)
      || take(re(`(${lead ? `${lead}\\s+(?:next\\s+|this\\s+)?` : '(?:on\\s+|next\\s+|this\\s+)?'})(${WD})`), (m) => {
        // "sat", "sun" and "wed" are also words, so alone they need "day", "on" or "next".
        if (/s$/i.test(m[2]) && !/^tues$/i.test(m[2])) return false
        if (!m[1] && !/day$/i.test(m[2])) return false
        return use(addDays(now, (dayIndex(m[2]) - weekday(now) + 7) % 7 || 7))
      })
  }

  /* repeats */
  let r: Repeat | null = null
  const rep = (unit: Repeat['unit'], every = 1, days: number[] = [], dom: number | null = null) => { r = { every, unit, days, dom, until: null, fromDone: false } }
  const list = `${WD}(?:\\s*(?:,|and|&|,\\s*and)\\s*${WD})*`
  const pick = (t: string) => [...new Set((t.match(new RegExp(WD, 'gi')) ?? []).map(dayIndex))]
  // "every morning" is every day, with the time read further down.
  rest = rest.replace(/\s(?:every|each)\s+(morning|afternoon|evening|night)(?=[\s,])/i, ' every day in the $1')
  void (take(re('(?:every|each)\\s+weekday|(?:\\s|^)on weekdays'), () => rep('week', 1, [1, 2, 3, 4, 5]))
    || take(re('(?:every|each)\\s+weekend'), () => rep('week', 1, [6, 0]))
    || take(re(`(?:every|each)\\s+(\\d{1,2}|two|three|four|other|second)\\s+weeks?\\s+on\\s+(${list})`), (m) => rep('week', num(m[1]), pick(m[2])))
    || take(re(`(?:every|each)\\s+(other\\s+)?(${list})`), (m) => rep('week', m[1] ? 2 : 1, pick(m[2])))
    || take(re('(?:(?:every|each)\\s+month\\s+on|monthly on|(?:every|each))\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)(?:\\s+of (?:the|each|every) month)?'), (m) => +m[1] >= 1 && +m[1] <= 31 ? rep('month', 1, [], +m[1]) : false)
    || take(re('(?:every|each)\\s+(?:(\\d{1,3}|two|three|four|five|six|other|second|third)\\s+)?(day|week|month|year)s?'), (m) => { const n = m[1] ? num(m[1]) : 1; return n > 0 ? rep(m[2].toLowerCase() as Repeat['unit'], n) : false })
    || take(re(`(?:on\\s+)?(${PLURAL}(?:\\s*(?:,|and|&)\\s*${PLURAL})*)`), (m) => rep('week', 1, pick(m[1])))
    || take(re('(daily|weekly|monthly|yearly|annually)'), (m) => rep(({ d: 'day', w: 'week', m: 'month' } as const)[m[1][0].toLowerCase() as 'd'] ?? 'year')))
  const repeat = r as Repeat | null
  if (repeat) {
    takeDate('until', (d) => { repeat.until = d })
    take(re('after (?:it.s |i.m )?(?:done|finish(?:ed|ing)?|completion)'), () => { repeat.fromDone = true })
    out.repeat = repeat
  }

  /* reminders */
  take(re(`remind(?:er)?(?:\\s+me)?\\s+${NUM}\\s*(m|mins?|minutes?|h|hrs?|hours?|days?)\\s+(?:before|ahead|earlier)`), (m) => { out.remind = num(m[1]) * (/^h/i.test(m[2]) ? 60 : /^d/i.test(m[2]) ? 1440 : 1) })
  if (out.remind == null) take(/^\s(?:remind me (?:to|about)|reminder to)(?=\s)/i, () => { out.remind = 0 })
  if (out.remind == null) take(re('(?:with a reminder|remind me)'), () => { out.remind = 0 })

  /* clock times and lengths */
  const t = readTimes(rest, now, opts.minute)
  rest = t.rest
  if (t.start != null) out.time = toTime(t.start)
  out.minutes = t.minutes
  out.day = t.day

  takeDate('(?:by|due(?:\\s+(?:on|by))?|before|deadline(?:\\s+is)?:?)', (d) => { out.due = d })
  // A task has one day, so a trip "from 5 to 9 jan" starts on the 5th and keeps its dates in the title.
  const days = rest.match(new RegExp(`\\s(?:from\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|–|to|until)\\s*\\d{1,2}(?:st|nd|rd|th)?\\s+(${MON})(?=[\\s,])`, 'i'))
  if (days && !out.day) out.day = dated(+days[1], days[2])
  else if (!out.day) takeDate('', (d) => { out.day = d })

  if (repeat) {
    const start = firstDay(repeat, out.day ?? now)
    if (out.day || !out.due) out.day = start
    if (repeat.unit === 'month' || repeat.unit === 'year') repeat.dom ??= +(out.day ?? out.due)!.slice(8)
  }
  // "by 5pm friday" is a deadline with a time, so it is planned for that moment as well.
  if (out.time && !out.day && out.due) out.day = out.due
  if (out.time && !out.day) {
    const [h, m] = out.time.split(':').map(Number)
    // `day` is the one being looked at, like a day picked in the calendar.
    out.day = opts.day ?? (opts.minute != null && h * 60 + m <= opts.minute ? addDays(now, 1) : now)
  }

  if (t.deadline && !out.due && !repeat) out.due = out.day

  rest = rest.replace(/\s+(?=[,;!?])/g, '').replace(/,(?:\s*,)+/g, ',').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '')
  const asked = rest.match(/^(?:(?:i|we)(?:.ve got| have| need| must|.ll)(?: to)?|(?:please )?(?:don.t forget|remember) to|(?:please )?add (?:a )?task to|please) (?=\S{2})/i)
  if (asked) rest = rest.slice(asked[0].length).replace(/^./, (c) => c.toUpperCase())
  if (rest.length + 3 < text.trim().length) rest = rest.replace(/^and\s+|\s+and$/gi, '')
  /* "Pack: passport, jacket, charger" */
  const parts = rest.match(/^(.{2,60}?):\s+(.+)$/)
  if (parts) {
    const steps = parts[2].split(/\s*[,;]\s*/).map((x) => x.replace(/^and\s+/i, '').trim()).filter(Boolean)
    if (steps.length > 1) { rest = parts[1]; out.steps = steps.map((x) => x[0].toUpperCase() + x.slice(1)) }
  }
  out.title = rest ? (out.remind != null ? rest[0].toUpperCase() + rest.slice(1) : rest) : text.trim()
  return out
}

/** "12.50 lunch" or "lunch 12.50" -> amount and note, with a category when the text names one. */
export function parseExpense(text: string): { amount: number; note: string; category: string } | null {
  const m = text.match(/(?:^|\s)[^\d\s.-]{0,3}(\d[\d,]*(?:\.\d{1,2})?)(?=\s|$)/)
  if (!m) return null
  const amount = Number(m[1].replace(/,/g, ''))
  if (!(amount > 0)) return null
  const note = text.replace(m[0], ' ').replace(/\s+/g, ' ').trim()
  const words: Record<string, RegExp> = {
    'Eating out': /lunch|dinner|coffee|cafe|restaurant|takeaway|pizza|brunch/i,
    Groceries: /grocer|supermarket|market/i,
    Transport: /bus|train|taxi|uber|lyft|fuel|gas\b|petrol|parking/i,
    Bills: /rent|electric|internet|phone bill|water bill|insurance/i,
    Health: /pharmacy|doctor|dentist|gym/i,
    Fun: /cinema|movie|game|concert/i,
  }
  const category = EXPENSES.find((c) => note.toLowerCase().includes(c.toLowerCase()) || words[c]?.test(note)) ?? 'Other'
  return { amount, note, category }
}
