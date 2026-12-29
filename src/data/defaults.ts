import type { Rec, Task } from './types'

export const TASK_DEFAULTS: Omit<Task, keyof Rec> = {
  title: '', day: null, time: null, minutes: 30, due: null, area: null, note: '', doneOn: null, status: 'todo', priority: 0, tags: [],
  bucketId: null, steps: [], repeat: null, series: null, remind: null, goalId: null, habitId: null, credit: 0, order: 0,
}
