import {
  Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Brain, Briefcase, CalendarDays, Check, ChevronDown,
  ChevronLeft, ChevronRight, Droplets, Dumbbell, Ellipsis, Flame, Footprints, Heart, House, Image, Languages, Laptop, Leaf,
  Menu, Minus, Moon, MoonStar, Music, NotebookPen, Palette, PanelLeft, Pencil, Phone, PiggyBank, Pin, Play, Plus, Rocket, RotateCcw,
  Search, Settings, Shapes, Snowflake, Sparkles, Sprout, Square, StickyNote, Sun, Sunrise, Sunset, Target, Trash2, Trees, Users,
  Utensils, Wallet, X, Zap, Hourglass, Bell, Flag, Repeat, SquareKanban, List, Inbox, ListChecks, ListTodo, Tag, SignalHigh, GripVertical, Scaling, EyeOff, QrCode, Cloud, ScanLine, type LucideIcon,
} from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  archive: Archive, down: ArrowDown, back: ArrowLeft, forward: ArrowRight, up: ArrowUp, open: ArrowUpRight, book: BookOpen, brain: Brain,
  briefcase: Briefcase, calendar: CalendarDays, check: Check, chevron: ChevronDown, left: ChevronLeft, right: ChevronRight,
  droplets: Droplets, dumbbell: Dumbbell, more: Ellipsis, flame: Flame, footprints: Footprints, heart: Heart, home: House,
  image: Image, languages: Languages, laptop: Laptop, leaf: Leaf, menu: Menu, minus: Minus, moon: Moon, night: MoonStar, music: Music,
  journal: NotebookPen, palette: Palette, panel: PanelLeft, pen: Pencil, phone: Phone, piggy: PiggyBank, pin: Pin, play: Play, plus: Plus,
  rocket: Rocket, reset: RotateCcw, search: Search, settings: Settings, shapes: Shapes, snow: Snowflake, sparkles: Sparkles,
  sprout: Sprout, stop: Square, note: StickyNote, sun: Sun, dawn: Sunrise, dusk: Sunset, target: Target, trash: Trash2, trees: Trees,
  users: Users, food: Utensils, wallet: Wallet, close: X, xp: Zap, countdown: Hourglass,
  bell: Bell, flag: Flag, repeat: Repeat, board: SquareKanban, list: List, bucket: Inbox, steps: ListChecks, tasks: ListTodo, tag: Tag, priority: SignalHigh,
  grip: GripVertical, size: Scaling, hide: EyeOff, qr: QrCode, cloud: Cloud, scan: ScanLine,
}
export const HABIT_ICONS = ['droplets', 'dumbbell', 'moon', 'leaf', 'book', 'laptop', 'sun', 'sparkles', 'piggy', 'phone', 'footprints', 'pen', 'languages', 'food', 'music', 'palette', 'heart', 'brain', 'home', 'sprout', 'target', 'rocket']

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const C = MAP[name] ?? Target
  return <C size={size} strokeWidth={1.7} aria-hidden="true" />
}
