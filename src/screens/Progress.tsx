import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { LiftKey, Session, Settings, TestEntry } from '../types'
import { LIFTS, TESTS, type TestDef } from '../seed'
import { bestE1rmSet, bestLogged, bestOf, dailyTotals, e1rmHow, feetInches, testFormat, testHistory, testOut, testUnitLabel, toGo } from '../lib/calc'
import { formatDate } from '../lib/date'
import { updateSession } from '../lib/sessions'
import { fmt, lengthOut, parseNum, weightLabel, weightOut } from '../lib/units'
import { ExerciseCard } from '../components/ExerciseCard'
import { CheckIcon, MedalIcon } from '../components/icons'
import { LineChart, type Point } from '../components/LineChart'
import { LongPressRow } from '../components/LongPress'
import { Sheet } from '../components/Sheet'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, Card, Empty, NumberInput, OptionalNote, ProgressBar, SectionTitle, TextInput } from '../components/ui'
import { testIn } from './TestDay'

const known = (t: TestEntry) => TESTS.some((d) => d.key === t.key)

export function Progress({ settings, openTestDay }: { settings: Settings; openTestDay: () => void }) {
  const toast = useToast()
  const allTests = useLiveQuery(() => db.tests.toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const daily = useLiveQuery(() => db.daily.toArray(), [])
  const [chart, setChart] = useState('bench')
  const [editTest, setEditTest] = useState<TestEntry | null>(null)
  const [editSession, setEditSession] = useState<number | null>(null)

  if (!allTests || !sessions || !daily) return null
  const tests = allTests.filter(known)

  // ----- chart data -----
  const liftSeries = (key: LiftKey) => {
    const byDate = new Map<string, { value: number; weight: number; reps: number }>()
    for (const s of sessions) {
      const best = bestE1rmSet(s.exercises.filter((e) => e.liftKey === key).flatMap((e) => e.logs))
      if (!best) continue
      const prev = byDate.get(s.date)
      if (!prev || best.value > prev.value) byDate.set(s.date, { value: best.value, weight: best.set.weight!, reps: best.set.reps! })
    }
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v }))
  }
  /** Best logged result per session for exercises with this tag (sprints, approach jumps). */
  const loggedSeries = (tag: 'sprint' | 'approach', toDisplay: (v: number) => number): Point[] =>
    sessions.flatMap((s) => {
      const vals = s.exercises
        .filter((e) => e.tag === tag)
        .map(bestLogged)
        .filter((v): v is number => v !== null)
      if (!vals.length) return []
      return [{ date: s.date, value: toDisplay(tag === 'sprint' ? Math.min(...vals) : Math.max(...vals)) }]
    })
  const testChart = (key: TestDef['key']) => {
    const def = TESTS.find((d) => d.key === key)!
    const target = settings.targets[key]
    return (
      <LineChart
        label={`${def.label} over time`}
        points={testHistory(tests, key).map((t) => ({ date: t.date, value: testOut(def, t.value, settings) }))}
        target={target != null ? testOut(def, target, settings) : null}
        format={(v) => fmt(v, def.unit === 'sec' ? 2 : 1)}
      />
    )
  }
  const dailySeries = (kind: 'pushups' | 'pullups') =>
    daily
      .map((l) => ({ date: l.date, value: dailyTotals(l)[kind] }))
      .filter((p) => p.value > 0)
      .sort((a, b) => a.date.localeCompare(b.date))

  const charts: { id: string; label: string; render: () => React.ReactNode }[] = [
    ...LIFTS.map((l) => ({
      id: l.key,
      label: `${l.label} 1RM`,
      render: () => {
        const series = liftSeries(l.key)
        const latest = series[series.length - 1]
        return (
          <>
            <LineChart label={`${l.label} estimated 1-rep max`} points={series.map((p) => ({ date: p.date, value: weightOut(p.value, settings) }))} />
            {latest && (
              <div className="mt-2 text-sm text-muted">
                Latest estimated 1-rep max:{' '}
                <span className="font-semibold text-ink">
                  {fmt(weightOut(latest.value, settings), 1)} {weightLabel(settings)}
                </span>
                <ShowHow lines={e1rmHow(latest.weight, latest.reps, settings)} />
              </div>
            )}
          </>
        )
      },
    })),
    { id: 'standingVert', label: 'Standing vertical', render: () => testChart('standingVert') },
    { id: 'approachTouch', label: 'Approach touch', render: () => testChart('approachTouch') },
    {
      id: 'approachLogged',
      label: 'Approach jumps (sessions)',
      render: () => <LineChart label="Best approach jump reach per session" points={loggedSeries('approach', (v) => lengthOut(v, settings))} />,
    },
    { id: 'broadJump', label: 'Broad jump', render: () => testChart('broadJump') },
    { id: 'sprint34', label: '3/4 sprint', render: () => testChart('sprint34') },
    {
      id: 'sprintLogged',
      label: 'Sprints (sessions)',
      render: () => <LineChart label="Best 3/4-court sprint per session" points={loggedSeries('sprint', (v) => v)} format={(v) => v.toFixed(2)} />,
    },
    { id: 'laneAgility', label: 'Lane agility', render: () => testChart('laneAgility') },
    { id: 'shuttle5105', label: '5-10-5', render: () => testChart('shuttle5105') },
    { id: 'bodyWeight', label: 'Bodyweight', render: () => testChart('bodyWeight') },
    {
      id: 'dailyPush',
      label: 'Daily push-ups',
      render: () => (
        <LineChart label="Push-ups per day" points={dailySeries('pushups')} target={settings.dailyGoals.pushups} format={(v) => String(Math.round(v))} />
      ),
    },
    {
      id: 'dailyPull',
      label: 'Daily pull-ups',
      render: () => (
        <LineChart label="Pull-ups per day" points={dailySeries('pullups')} target={settings.dailyGoals.pullups} format={(v) => String(Math.round(v))} />
      ),
    },
  ]
  const active = charts.find((c) => c.id === chart) ?? charts[0]

  // ----- records -----
  const records = [
    ...TESTS.filter((d) => d.key !== 'bodyWeight').flatMap((def) => {
      const h = testHistory(tests, def.key)
      const best = bestOf(
        def,
        h.map((t) => t.value),
      )
      if (best === undefined) return []
      return [{ label: def.label, value: testFormat(def, best, settings), date: h.find((t) => t.value === best)!.date }]
    }),
    ...LIFTS.flatMap((l) => {
      const s = liftSeries(l.key)
      if (!s.length) return []
      const best = s.reduce((a, p) => (p.value > a.value ? p : a))
      return [{ label: `${l.label} (from sessions)`, value: `${fmt(weightOut(best.value, settings), 1)} ${weightLabel(settings)}`, date: best.date }]
    }),
  ]

  const removeSession = async (s: Session) => {
    await db.sessions.delete(s.id!)
    toast('Session deleted', async () => void (await db.sessions.put(s)))
  }
  const removeTest = async (t: TestEntry) => {
    await db.tests.delete(t.id!)
    toast('Test result deleted', async () => void (await db.tests.put(t)))
  }
  const editing = sessions.find((s) => s.id === editSession)
  const history = [...sessions].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div>
      <Card data-stagger className="flex items-center gap-3">
        <div className="flex-1">
          <div className="font-semibold">Test Day</div>
          <div className="text-sm text-muted">Start anytime. Best of 2–3 tries is saved.</div>
        </div>
        <Button onClick={openTestDay}>Start</Button>
      </Card>

      <SectionTitle>Tests</SectionTitle>
      <div className="space-y-2">
        {TESTS.map((def) => (
          <TestCard key={def.key} def={def} history={testHistory(tests, def.key)} target={settings.targets[def.key]} settings={settings} />
        ))}
      </div>

      <SectionTitle>Charts</SectionTitle>
      <Card data-stagger>
        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {charts.map((c) => (
            <button
              key={c.id}
              onClick={(e) => {
                setChart(c.id)
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
              }}
              className={`min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold whitespace-nowrap ${c.id === active.id ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-muted'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {active.render()}
      </Card>

      <SectionTitle>Personal records</SectionTitle>
      {records.length === 0 ? (
        <Empty>Beat a best and it shows up here.</Empty>
      ) : (
        <div data-stagger className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {records.map((r) => (
            <div key={r.label} className="flex min-h-13 items-center gap-3 px-4 py-2">
              <MedalIcon className="shrink-0 text-accent" />
              <div className="flex-1">
                <div className="font-medium">{r.label}</div>
                <div className="text-xs text-muted">{formatDate(r.date)}</div>
              </div>
              <div className="tabular font-bold">{r.value}</div>
            </div>
          ))}
        </div>
      )}

      <SectionTitle>Session history</SectionTitle>
      {history.length === 0 ? (
        <Empty>Sessions you log on Today show up here.</Empty>
      ) : (
        <div data-stagger className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {history.map((s) => {
            const sets = s.exercises.reduce((a, e) => a + e.logs.length, 0)
            return (
              <LongPressRow
                key={s.id}
                menuTitle={s.title}
                onTap={() => setEditSession(s.id!)}
                actions={[
                  { label: 'Edit', onSelect: () => setEditSession(s.id!) },
                  { label: 'Delete', danger: true, onSelect: () => removeSession(s) },
                ]}
                className="flex min-h-14 items-center gap-3 px-4 py-2"
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${s.completed ? 'bg-accent text-accent-ink' : 'border-2 border-line text-transparent'}`}
                >
                  <CheckIcon width={16} height={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{s.title}</div>
                  <div className="text-xs text-muted">
                    {formatDate(s.date)} · {s.minutes} min{sets ? ` · ${sets} ${sets === 1 ? 'set' : 'sets'}` : ''}
                  </div>
                </div>
              </LongPressRow>
            )
          })}
        </div>
      )}

      <SectionTitle>Test history</SectionTitle>
      {tests.length === 0 ? (
        <Empty>No tests logged yet.</Empty>
      ) : (
        <div data-stagger className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {[...tests]
            .sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
            .map((t) => {
              const def = TESTS.find((d) => d.key === t.key)!
              return (
                <LongPressRow
                  key={t.id}
                  menuTitle={def.label}
                  onTap={() => setEditTest(t)}
                  actions={[
                    { label: 'Edit', onSelect: () => setEditTest(t) },
                    { label: 'Delete', danger: true, onSelect: () => removeTest(t) },
                  ]}
                  className="flex min-h-13 items-center gap-3 px-4 py-2"
                >
                  <div className="flex-1">
                    <div className="font-medium">{def.label}</div>
                    <div className="text-xs text-muted">{formatDate(t.date)}</div>
                  </div>
                  {t.pr && <MedalIcon className="text-accent" aria-label="Personal record" />}
                  <div className="tabular font-semibold">{testFormat(def, t.value, settings)}</div>
                </LongPressRow>
              )
            })}
        </div>
      )}
      <p className="mt-3 px-1 text-center text-xs text-muted">Press and hold an entry for more options.</p>

      {editing && <SessionEditor key={editing.id} session={editing} history={sessions} settings={settings} onClose={() => setEditSession(null)} />}
      {editTest && <EditTestSheet key={editTest.id} entry={editTest} settings={settings} onClose={() => setEditTest(null)} />}
    </div>
  )
}

/** Best vs goal (with how much is left, to 0.01), and this test vs last test vs first test. */
function TestCard({ def, history, target, settings: s }: { def: TestDef; history: TestEntry[]; target: number | null; settings: Settings }) {
  const best = bestOf(
    def,
    history.map((h) => h.value),
  )
  const latest = history[history.length - 1]
  const previous = history[history.length - 2]
  const first = history[0]
  const goal = best !== undefined && target != null ? toGo(def, best, target, s) : null
  const unit = testUnitLabel(def, s)
  const progress = best !== undefined && target ? (def.higherIsBetter ? best / target : target / best) : 0
  const vertical = def.key === 'approachTouch' && best !== undefined && s.standingReach != null ? best - s.standingReach : null

  // Not tested yet: one quiet line, so the list stays short.
  if (best === undefined)
    return (
      <div data-stagger className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-dashed border-line px-4 text-sm">
        <span className="font-medium">{def.label}</span>
        <span className="text-muted">{target != null ? `goal ${testFormat(def, target, s)}` : 'not tested'}</span>
      </div>
    )

  return (
    <Card data-stagger>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{def.label}</span>
        {target != null && <span className="text-sm text-muted">goal {testFormat(def, target, s)}</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="tabular text-2xl font-bold">{best !== undefined ? testFormat(def, best, s) : '–'}</span>
        {best !== undefined && def.key === 'broadJump' && s.lengthUnit === 'in' && <span className="text-sm text-muted">({feetInches(best)})</span>}
        {vertical !== null && (
          <span className="text-sm text-muted">
            = {fmt(lengthOut(vertical, s), 2)} {unit} vertical
          </span>
        )}
      </div>
      {goal && (
        <div className="mt-2">
          <ProgressBar value={progress} />
          <div className="mt-1 flex items-start justify-between gap-2 text-sm">
            <span className={`tabular font-semibold ${goal.reached ? 'text-good' : ''}`}>
              {goal.reached ? 'Goal reached' : `${goal.left.toFixed(2)} ${unit} to go`}
            </span>
            <ShowHow lines={goal.lines} />
          </div>
        </div>
      )}
      {history.length > 1 && (
        <div className="tabular mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          {[
            ['This test', latest],
            ['Last test', previous],
            ['First test', first],
          ].map(([label, t]) => {
            const e = t as TestEntry
            return (
              <div key={label as string} className="rounded-xl bg-surface-2 px-1 py-2">
                <div className="text-[11px] text-muted">{label as string}</div>
                <div className="font-semibold">{fmt(testOut(def, e.value, s), 2)}</div>
                <div className="text-[11px] text-muted">{formatDate(e.date, { month: 'short', day: 'numeric' })}</div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

function SessionEditor({ session, history, settings, onClose }: { session: Session; history: Session[]; settings: Settings; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(session.date)
  const [minutes, setMinutes] = useState(String(session.minutes))
  const [completed, setCompleted] = useState(session.completed)
  const [note, setNote] = useState(session.note ?? '')
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  const id = session.id!
  return (
    <Sheet open={open} onClose={close} title={session.title}>
      <div className="space-y-3 pb-2">
        <div className="flex gap-2">
          <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="flex-1" />
          <NumberInput label="Minutes" suffix="min" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-surface px-4">
          <span className="font-medium">Completed</span>
          <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
        </label>
        <OptionalNote value={note} onChange={setNote} />
        <Button
          className="w-full"
          onClick={async () => {
            if (!date) return toast('Pick a date')
            await updateSession(id, (s) => {
              s.date = date
              s.weekday = new Date(date + 'T00:00').getDay() as Session['weekday']
              s.minutes = Math.max(0, Math.round(Number(minutes) || 0))
              s.completed = completed
              s.note = note.trim() || undefined
            })
            toast('Session updated')
            close()
          }}
        >
          Save details
        </Button>
        <h3 className="pt-2 text-sm font-semibold tracking-wide text-muted uppercase">Exercises</h3>
        <p className="-mt-2 text-xs text-muted">Sets save as soon as you log or edit them.</p>
        {session.exercises.map((e, i) => (
          <ExerciseCard
            key={e.exId + i}
            exercise={e}
            index={i}
            ensureSession={async () => id}
            date={session.date}
            history={history}
            settings={settings}
            live={false}
          />
        ))}
      </div>
    </Sheet>
  )
}

function EditTestSheet({ entry, settings, onClose }: { entry: TestEntry; settings: Settings; onClose: () => void }) {
  const toast = useToast()
  const def = TESTS.find((d) => d.key === entry.key)!
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(entry.date)
  const [value, setValue] = useState(String(testOut(def, entry.value, settings)))
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title={`Edit ${def.label}`}>
      <div className="space-y-3 pb-2">
        <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <NumberInput
          label={`Best (${def.kind === 'e1rm' ? 'estimated 1RM' : 'saved result'})`}
          suffix={testUnitLabel(def, settings)}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          className="w-full"
          onClick={async () => {
            const n = parseNum(value)
            if (!n || n <= 0 || !date) return toast('Check the date and value')
            const v = testIn(def, n, settings)
            await db.tests.put({ ...entry, date, value: v, tries: entry.tries.length > 1 ? entry.tries : [v] })
            close()
            toast('Test result updated')
          }}
        >
          Save changes
        </Button>
      </div>
    </Sheet>
  )
}
