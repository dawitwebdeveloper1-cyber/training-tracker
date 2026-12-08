import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { DailyKind, DailySet, Settings } from '../types'
import { dailyStreak, dailyTotals } from '../lib/calc'
import { addDays, formatDate, todayISO } from '../lib/date'
import { uid } from '../lib/uid'
import { FlameIcon } from '../components/icons'
import { useToast } from '../components/Toast'
import { Card, NumberInput, ProgressBar, Segmented } from '../components/ui'

const LABEL: Record<DailyKind, string> = {
  pushups: 'Push-ups',
  pullups: 'Pull-ups',
  halfPullups: 'Half pull-ups',
  negatives: 'Negatives',
  situps: 'Sit-ups',
}

async function addSet(date: string, kind: DailyKind, reps: number) {
  const set: DailySet = { id: uid(), kind, reps, at: Date.now() }
  await db.transaction('rw', db.daily, async () => {
    const log = (await db.daily.get(date)) ?? { date, sets: [] }
    log.sets.push(set)
    await db.daily.put(log)
  })
  return set
}

async function removeSet(date: string, id: string) {
  await db.transaction('rw', db.daily, async () => {
    const log = await db.daily.get(date)
    if (!log) return
    log.sets = log.sets.filter((s) => s.id !== id)
    await db.daily.put(log)
  })
}

export function Daily({ settings }: { settings: Settings }) {
  const toast = useToast()
  const today = todayISO()
  const logs = useLiveQuery(() => db.daily.toArray(), [])
  if (!logs) return null
  const log = logs.find((l) => l.date === today)
  const t = dailyTotals(log)
  const goals = settings.dailyGoals
  const streak = dailyStreak(logs, today)

  const add = async (kind: DailyKind, reps: number) => {
    const set = await addSet(today, kind, reps)
    toast(`+${reps} ${LABEL[kind].toLowerCase()}`, () => removeSet(today, set.id))
  }

  return (
    <div className="space-y-3">
      <Card data-stagger className="flex items-center gap-3">
        <FlameIcon className="text-accent" width={28} height={28} />
        <div className="flex-1">
          <div className="tabular text-2xl leading-none font-bold">{streak}</div>
          <div className="text-sm text-muted">day streak</div>
        </div>
        <div className="text-right text-xs text-muted">Sets, not to failure.</div>
      </Card>

      <Counter label="Push-ups" done={t.pushups} goal={goals.pushups} steps={[5, 10, 15, 20]} onAdd={(n) => add('pushups', n)} />
      <PullUps totals={t} goal={goals.pullups} onAdd={add} />
      <Counter label="Sit-ups" done={t.situps} goal={goals.situps} steps={[10, 15, 20, 25]} onAdd={(n) => add('situps', n)} />

      {log && log.sets.length > 0 && (
        <Card data-stagger>
          <div className="mb-2 font-semibold">Today's sets</div>
          <div className="flex flex-wrap gap-1.5">
            {log.sets.map((s) => (
              <button
                key={s.id}
                onClick={async () => {
                  await removeSet(today, s.id)
                  toast(`Removed ${s.reps} ${LABEL[s.kind].toLowerCase()}`, () =>
                    db.transaction('rw', db.daily, async () => {
                      const l = (await db.daily.get(today)) ?? { date: today, sets: [] }
                      l.sets.push(s)
                      l.sets.sort((a, b) => a.at - b.at)
                      await db.daily.put(l)
                    }),
                  )
                }}
                className="tabular min-h-10 rounded-xl bg-surface-2 px-3 text-sm"
                aria-label={`Remove ${s.reps} ${LABEL[s.kind]}`}
              >
                {s.reps} {LABEL[s.kind].toLowerCase()} ×
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Tap a set to remove it.</p>
        </Card>
      )}

      <Card data-stagger>
        <div className="mb-2 font-semibold">Last 7 days</div>
        <table className="tabular w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-left font-medium">Day</th>
              <th className="text-right font-medium">Push</th>
              <th className="text-right font-medium">Pull</th>
              <th className="text-right font-medium">Half / neg</th>
              <th className="text-right font-medium">Sit</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 7 }, (_, i) => {
              const date = addDays(today, -i)
              const d = dailyTotals(logs.find((l) => l.date === date))
              return (
                <tr key={date} className="border-t border-line">
                  <td className="py-1.5">{i === 0 ? 'Today' : formatDate(date, { weekday: 'short', day: 'numeric' })}</td>
                  <td className="text-right">{d.pushups}</td>
                  <td className="text-right">{d.pullups}</td>
                  <td className="text-right">
                    {d.halfPullups} / {d.negatives}
                  </td>
                  <td className="text-right">{d.situps}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function Counter({
  label,
  done,
  goal,
  steps,
  onAdd,
  children,
}: {
  label: string
  done: number
  goal: number
  steps: number[]
  onAdd: (n: number) => void
  children?: React.ReactNode
}) {
  const [custom, setCustom] = useState<string | null>(null)
  const left = Math.max(0, goal - done)
  return (
    <Card data-stagger>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <span className="tabular text-sm text-muted">
          <span className="text-2xl font-bold text-ink">{done}</span> / {goal}
        </span>
      </div>
      <div className="mt-2">
        <ProgressBar value={goal ? done / goal : 0} />
        <div className="mt-1 text-xs text-muted">{left ? `${left} to go` : 'Goal done for today'}</div>
      </div>
      {children}
      <div className="mt-3 flex gap-2">
        {steps.map((n) => (
          <button key={n} onClick={() => onAdd(n)} className="tabular min-h-12 flex-1 rounded-xl bg-surface-2 text-base font-semibold active:opacity-70">
            +{n}
          </button>
        ))}
      </div>
      {custom === null ? (
        <button onClick={() => setCustom('')} className="mt-1 min-h-10 text-sm font-medium text-accent">
          Other number
        </button>
      ) : (
        <div className="mt-2 flex items-end gap-2">
          <NumberInput aria-label={`${label}: other number`} inputMode="numeric" autoFocus value={custom} onChange={(e) => setCustom(e.target.value)} />
          <button
            className="min-h-12 rounded-xl bg-accent px-4 font-semibold text-accent-ink disabled:opacity-40"
            disabled={!(parseInt(custom, 10) > 0)}
            onClick={() => {
              onAdd(parseInt(custom, 10))
              setCustom(null)
            }}
          >
            Add
          </button>
        </div>
      )}
    </Card>
  )
}

function PullUps({ totals, goal, onAdd }: { totals: Record<DailyKind, number>; goal: number; onAdd: (kind: DailyKind, n: number) => void }) {
  const [kind, setKind] = useState<'pullups' | 'halfPullups' | 'negatives'>('pullups')
  return (
    <Counter label="Pull-ups" done={totals.pullups} goal={goal} steps={[1, 2, 3, 5]} onAdd={(n) => onAdd(kind, n)}>
      <div className="mt-3">
        <Segmented
          value={kind}
          options={[
            { value: 'pullups', label: 'Full' },
            { value: 'halfPullups', label: 'Half reps' },
            { value: 'negatives', label: 'Negatives' },
          ]}
          onChange={setKind}
        />
        <p className="mt-1.5 text-xs text-muted">
          Pull-up builder today: {totals.halfPullups} half reps · {totals.negatives} slow negatives (jump up, lower for 3–5 s). The bar counts full pull-ups.
        </p>
      </div>
    </Counter>
  )
}
