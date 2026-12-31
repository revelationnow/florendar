import type { Day } from './dates'

/**
 * Every saved thing is a flat record with an id and a last-changed time, and deleting only marks it.
 * Two devices can therefore be merged record by record: the newer `updatedAt` wins. See backend.ts.
 */
export interface Rec {
  id: string
  updatedAt: number
  createdAt: number
  deleted?: boolean
}

export type AreaId = 'health' | 'mind' | 'work' | 'money' | 'home' | 'people' | 'growth'
export type FlowerKind = 'daisy' | 'pansy' | 'lupine' | 'tulip' | 'cosmos' | 'foxglove' | 'poppy' | 'bluebell'
export type ColorId =
  | 'blue' | 'coral' | 'indigo' | 'sage' | 'amber' | 'navy' | 'sand' | 'mauve' | 'green' | 'rose' | 'teal' | 'olive'

/** A habit with a widget is also driven by that card, e.g. pouring a glass logs the water habit. */
export type WidgetId = 'water' | 'sleep' | 'breathe'

export interface Habit extends Rec {
  name: string
  icon: string
  color: ColorId
  flower: FlowerKind
  area: AreaId
  kind: 'check' | 'count' | 'minutes'
  target: number
  unit: string
  freq: 'daily' | 'weekly'
  /** Weekdays it is planned for (0 Sunday). Empty means every day. */
  days: number[]
  widget?: WidgetId
  order: number
  archived?: boolean
}

/** id is `${habitId}:${day}`, so the same day logged on two devices is one record. */
export interface Log extends Rec {
  habitId: string
  day: Day
  value: number
}

export interface Repeat {
  every: number
  unit: 'day' | 'week' | 'month' | 'year'
  /** Weekdays for a weekly repeat (0 Sunday). Empty means the weekday it started on. */
  days: number[]
  /** Day of the month to aim for, so the 31st comes back after February. */
  dom: number | null
  until: Day | null
  /** Count from when it was last done instead of from its planned day. */
  fromDone: boolean
}

export type Priority = 0 | 1 | 2 | 3

export interface Task extends Rec {
  title: string
  /** When it's planned for. */
  day: Day | null
  time: string | null
  minutes: number
  /** When it has to be finished by. */
  due: Day | null
  area: AreaId | null
  note: string
  doneOn: Day | null
  status: 'todo' | 'doing'
  /** 0 none, 1 low, 2 medium, 3 high */
  priority: Priority
  tags: string[]
  /** null is the inbox. */
  bucketId: string | null
  steps: Milestone[]
  repeat: Repeat | null
  /** Shared by every occurrence of a repeating task. The next one's id is `${series}:${day}`. */
  series: string | null
  /** Minutes before its time to send a reminder; null for none. */
  remind: number | null
  goalId: string | null
  /** Finishing the task also counts towards this habit; `credit` is what was added. */
  habitId: string | null
  credit: number
  order: number
}

export interface Bucket extends Rec { name: string; color: ColorId; order: number }

export interface Milestone { id: string; title: string; done: boolean }

export interface Goal extends Rec {
  title: string
  year: number
  area: AreaId
  icon: string
  /** number: typed in; milestones: steps ticked; books, habit and tasks: counted from the rest of the app. */
  metric: 'number' | 'milestones' | 'books' | 'habit' | 'tasks'
  target: number
  current: number
  unit: string
  milestones: Milestone[]
  habitId: string | null
  achievedOn: Day | null
}

/** id is the day. */
export interface Entry extends Rec {
  mood: number | null
  energy: number | null
  good: [string, string, string]
  text: string
}

export interface Book extends Rec {
  title: string
  author: string
  status: 'want' | 'reading' | 'finished'
  color: string
  pages: number
  page: number
  rating: number
  finishedOn: Day | null
}

export interface Txn extends Rec {
  day: Day
  amount: number
  kind: 'expense' | 'income'
  category: string
  note: string
}

/** id is the category name. */
export interface Budget extends Rec { limit: number }

export interface Vision extends Rec { caption: string; art: string | null; image: string | null; order: number }

export interface Note extends Rec { title: string; body: string; color: ColorId; pinned: boolean }

/** id is the first day of the week. */
export interface Reset extends Rec {
  checks: string[]
  well: string
  release: string
  intention: string
  doneOn: Day | null
}

export interface Countdown extends Rec { title: string; day: Day; color: ColorId }

export type SceneId = 'dawn' | 'day' | 'dusk' | 'night'

/** The colors a person picks; the rest of the interface is mixed from them. */
export interface Scheme { bg: string; card: string; ink: string; accent: string; warm: string }

/** How a tile on the Today page differs from its usual look. */
export type Screen = 'wide' | 'mid' | 'phone'
/** Width in columns out of 12, and height in pixels. What is missing is as usual. */
export interface Box { w?: number; h?: number }
export interface TileLook {
  color?: string
  /** Sizes are kept per kind of screen, as one that suits a computer rarely suits a phone. */
  box?: Partial<Record<Screen, Box>>
  /** From before tiles could be resized freely. */
  size?: 's' | 'm' | 'l' | 'full'
}

export interface Settings extends Rec {
  /** Null for the standard scheme. */
  scheme: Scheme | null
  /** Tile ids as arranged. Tiles missing here follow in their usual order. */
  order: string[]
  looks: Record<string, TileLook>
  /** Whether Today's tiles reorder through the day, by `rank`. */
  follow: boolean
  /** Priority of a tile from 0 to 4 in the morning, afternoon, evening and at night. Missing ones use the usual. */
  rank: Record<string, number[]>
  name: string
  currency: string
  weekStart: number
  scene: 'auto' | SceneId
  booksPerYear: number
  hidden: string[]
  onboarded: boolean
  sample: boolean
  /** For tasks with a day but no time, and for deadlines. */
  remindTime: string
  remindDeadlines: boolean
  /** Evening nudge about habits still open, or null. */
  habitNudge: string | null
}

export interface Tables {
  habits: Habit
  logs: Log
  tasks: Task
  buckets: Bucket
  goals: Goal
  entries: Entry
  books: Book
  txns: Txn
  budgets: Budget
  visions: Vision
  notes: Note
  resets: Reset
  countdowns: Countdown
  settings: Settings
}
export type TableId = keyof Tables
export const TABLES: TableId[] = [
  'habits', 'logs', 'tasks', 'buckets', 'goals', 'entries', 'books', 'txns', 'budgets', 'visions', 'notes', 'resets',
  'countdowns', 'settings',
]

export type State = { [T in TableId]: Record<string, Tables[T]> }

/** One changed record, the unit that is saved, backed up and, later, synced. */
export type Change = { [T in TableId]: { table: T; rec: Tables[T] } }[TableId]
