import type { AreaId, ColorId, FlowerKind } from './types'

export type Ring = 'Body' | 'Mind' | 'Life'
export const AREAS: { id: AreaId; name: string; icon: string; ring: Ring; color: string }[] = [
  { id: 'health', name: 'Health & body', icon: 'heart', ring: 'Body', color: '#f2a07f' },
  { id: 'mind', name: 'Mind', icon: 'brain', ring: 'Mind', color: '#a9a4f0' },
  { id: 'work', name: 'Work & study', icon: 'briefcase', ring: 'Life', color: '#8fb4ee' },
  { id: 'money', name: 'Money', icon: 'wallet', ring: 'Life', color: '#a5cf9a' },
  { id: 'home', name: 'Home', icon: 'home', ring: 'Life', color: '#e6c784' },
  { id: 'people', name: 'People', icon: 'users', ring: 'Life', color: '#ee9ab8' },
  { id: 'growth', name: 'Growth', icon: 'sprout', ring: 'Mind', color: '#7fd1ba' },
]
export const areaOf = (id: AreaId) => AREAS.find((a) => a.id === id) ?? AREAS[0]

/** tile: card fill, petal: flower and accents */
export const COLORS: Record<ColorId, { tile: string; petal: string }> = {
  blue: { tile: '#2f5f86', petal: '#8cc4f2' },
  coral: { tile: '#8a4b3b', petal: '#ffb08a' },
  indigo: { tile: '#4c5290', petal: '#b3baff' },
  sage: { tile: '#4d6f60', petal: '#c3e8cf' },
  amber: { tile: '#7a5836', petal: '#ffd08a' },
  navy: { tile: '#354b7a', petal: '#9db8f5' },
  sand: { tile: '#765a4d', petal: '#ffd3bd' },
  mauve: { tile: '#775070', petal: '#f7b9e2' },
  green: { tile: '#3d6b46', petal: '#a9dd9c' },
  rose: { tile: '#87405f', petal: '#ff9fbd' },
  teal: { tile: '#2c6866', petal: '#8ee0d3' },
  olive: { tile: '#6b6535', petal: '#e6dc8a' },
}
export const COLOR_IDS = Object.keys(COLORS) as ColorId[]
export const FLOWERS: FlowerKind[] = ['daisy', 'pansy', 'lupine', 'tulip', 'cosmos', 'foxglove', 'poppy', 'bluebell']
export const EXPENSES = ['Groceries', 'Eating out', 'Home', 'Transport', 'Health', 'Fun', 'Shopping', 'Bills', 'Other']
export const INCOMES = ['Salary', 'Side work', 'Gift', 'Other']
export const MOODS = [
  { emoji: '😞', label: 'Rough' }, { emoji: '😕', label: 'Low' }, { emoji: '😐', label: 'Okay' },
  { emoji: '🙂', label: 'Good' }, { emoji: '😄', label: 'Great' },
]
