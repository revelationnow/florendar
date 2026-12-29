import { useState } from 'react'
import { settingsOf, useDb, eraseAll } from '../data/store'
import { startAgain } from '../sync/sync'
import { BreatheCard, SleepCard, WaterCard } from '../cards/body'
import { HabitsCard, Hero } from '../cards/garden'
import { BalanceCard, ConsistencyCard, CountdownCard, ForestCard, GoalsCard, MoneyCard, MoodCard, ShelfCard, TasksCard, TimelineCard, VisionCard } from '../cards/life'
import { Tiles } from '../cards/Tiles'
import type { Day } from '../data/dates'
import { Sheet } from '../ui/ui'

type P = { day: Day; minute: number }
export const DASH_CARDS: { id: string; name: string; view: (p: P) => React.ReactNode }[] = [
  { id: 'habits', name: 'Habits', view: ({ day }) => <HabitsCard day={day} /> },
  { id: 'water', name: 'Drink water', view: ({ day }) => <WaterCard day={day} /> },
  { id: 'mood', name: 'Mood', view: ({ day }) => <MoodCard day={day} /> },
  { id: 'timeline', name: 'Your day', view: (p) => <TimelineCard {...p} /> },
  { id: 'tasks', name: 'To do', view: ({ day }) => <TasksCard day={day} /> },
  { id: 'shelf', name: 'Bookshelf', view: ({ day }) => <ShelfCard day={day} /> },
  { id: 'sleep', name: 'Sleep', view: ({ day }) => <SleepCard day={day} /> },
  { id: 'forest', name: 'Forest', view: ({ day }) => <ForestCard day={day} /> },
  { id: 'breathe', name: 'Breathe', view: ({ day }) => <BreatheCard day={day} /> },
  { id: 'balance', name: 'Life balance', view: ({ day }) => <BalanceCard day={day} /> },
  { id: 'consistency', name: 'Consistency', view: ({ day }) => <ConsistencyCard day={day} /> },
  { id: 'goals', name: 'Goals', view: ({ day }) => <GoalsCard day={day} /> },
  { id: 'vision', name: 'Vision board', view: () => <VisionCard /> },
  { id: 'countdown', name: 'Countdown', view: ({ day }) => <CountdownCard day={day} /> },
  { id: 'money', name: 'Money', view: ({ day }) => <MoneyCard day={day} /> },
]

export function TodayPage({ day, minute, hour }: P & { hour: number }) {
  const f = settingsOf(useDb())
  const [fresh, setFresh] = useState(false)
  return (
    <div className="dash">
      {f.sample && <p className="sample">You're looking around with sample data.<button onClick={() => setFresh(true)}>Start my own</button></p>}
      {fresh && <Sheet title="Start your own planner?" onClose={() => setFresh(false)}><p>This clears the sample, along with anything you added while looking around.</p><div className="form-end"><button className="btn" onClick={() => setFresh(false)}>Not yet</button><button className="btn primary" onClick={async () => { await eraseAll(); startAgain() }}>Clear and start</button></div></Sheet>}
      <Hero day={day} hour={hour} />
      <Tiles tiles={DASH_CARDS.map((c) => ({ id: c.id, name: c.name, view: c.view({ day, minute }) }))} />
    </div>
  )
}
