import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { LiftKey, Settings, TestEntry, TestKey } from '../types'
import { LIFTS, TESTS, type TestDef } from '../seed'
import {
  bestE1rmSet,
  e1rmHow,
  isBetter,
  lastTestDate,
  shooting,
  testDue,
  testFormat,
  testHistory,
  testOut,
  testProgress,
  testUnitLabel,
  weeklyMinutesSeries,
} from '../lib/calc'
import { formatDate, mondayOf, todayISO } from '../lib/date'
import { fmt, lengthIn, parseNum, weightIn, weightLabel, weightOut } from '../lib/units'
import { MedalIcon } from '../components/icons'
import { LineChart, type Point } from '../components/LineChart'
import { LongPressRow } from '../components/LongPress'
import { Sheet } from '../components/Sheet'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, Card, Empty, NumberInput, OptionalNote, ProgressBar, SectionTitle, TextInput } from '../components/ui'

/** Display value typed by the user → canonical unit. */
function testIn(def: TestDef, v: number, s: Settings): number {
  if (def.unit === 'length') return lengthIn(v, s)
  if (def.unit === 'weight') return weightIn(v, s)
  return v
}

export function Progress({ settings }: { settings: Settings }) {
  const toast = useToast()
  const tests = useLiveQuery(() => db.tests.toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const hoops = useLiveQuery(() => db.hoops.toArray(), [])
  const [logging, setLogging] = useState(false)
  const [editing, setEditing] = useState<TestEntry | null>(null)
  const [chart, setChart] = useState<string>('runningVert')

  if (!tests || !sessions || !hoops) return null
  const today = todayISO()
  const due = testDue(tests, today)
  const last = lastTestDate(tests)

  // ----- chart data -----
  const liftSeries = (key: LiftKey) => {
    const byDate = new Map<string, { value: number; weight: number; reps: number }>()
    for (const s of sessions) {
      const best = bestE1rmSet(s.blocks.filter((b) => b.liftKey === key).flatMap((b) => b.sets))
      if (!best) continue
      const prev = byDate.get(s.date)
      if (!prev || best.value > prev.value) byDate.set(s.date, { value: best.value, weight: best.set.weight!, reps: best.set.reps! })
    }
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v }))
  }
  const weekly = weeklyMinutesSeries(sessions, hoops)
  const shootingPoints = hoops.map((h) => ({ date: h.date, value: shooting([h]).pct })).filter((p): p is Point => p.value !== null)
  const allShooting = shooting(hoops)

  const charts: { id: string; label: string; render: () => React.ReactNode }[] = [
    ...TESTS.map((def) => ({
      id: def.key,
      label: def.label,
      render: () => {
        const target = settings.targets[def.key]
        return (
          <LineChart
            label={`${def.label} over time`}
            points={testHistory(tests, def.key).map((t) => ({ date: t.date, value: testOut(def, t.value, settings) }))}
            target={target != null ? testOut(def, target, settings) : null}
          />
        )
      },
    })),
    ...LIFTS.map((l) => ({
      id: l.key,
      label: `${l.label} e1RM`,
      render: () => {
        const series = liftSeries(l.key)
        const latest = series[series.length - 1]
        return (
          <>
            <LineChart label={`${l.label} estimated 1-rep max`} points={series.map((p) => ({ date: p.date, value: weightOut(p.value, settings) }))} />
            {latest && (
              <div className="mt-2">
                <div className="text-sm text-muted">
                  Latest estimated 1-rep max:{' '}
                  <span className="font-semibold text-ink">
                    {fmt(weightOut(latest.value, settings))} {weightLabel(settings)}
                  </span>
                </div>
                <ShowHow lines={e1rmHow(latest.weight, latest.reps, settings)} />
              </div>
            )}
          </>
        )
      },
    })),
    {
      id: 'minutes',
      label: 'Weekly minutes',
      render: () => {
        const latest = weekly[weekly.length - 1]
        const wk = latest?.date ?? mondayOf(today)
        const inWk = (d: string) => mondayOf(d) === wk
        const parts = [...sessions, ...hoops].filter((x) => inWk(x.date)).map((x) => x.minutes)
        return (
          <>
            <LineChart label="Weekly training minutes" points={weekly} format={(v) => `${Math.round(v)}`} />
            {latest && (
              <ShowHow lines={[`Week of ${formatDate(wk)}: every training and hoops session that week`, `= ${parts.join(' + ')}`, `= ${latest.value} min`]} />
            )}
          </>
        )
      },
    },
    {
      id: 'shooting',
      label: 'Shooting %',
      render: () => (
        <>
          <LineChart label="Shooting percentage per session" points={shootingPoints} format={(v) => `${Math.round(v)}%`} />
          {allShooting.attempts > 0 && (
            <div className="mt-2">
              <div className="text-sm text-muted">
                All-time: <span className="font-semibold text-ink">{fmt(allShooting.pct!)}%</span>
              </div>
              <ShowHow lines={allShooting.lines} />
            </div>
          )}
        </>
      ),
    },
  ]
  const active = charts.find((c) => c.id === chart) ?? charts[0]

  // ----- records -----
  const records = [
    ...TESTS.filter((d) => d.key !== 'bodyWeight').flatMap((def) => {
      const h = testHistory(tests, def.key)
      if (!h.length) return []
      const best = h.reduce((a, t) => (isBetter(def, t.value, a.value) ? t : a))
      return [{ label: def.label, value: testFormat(def, best.value, settings), date: best.date }]
    }),
    ...LIFTS.flatMap((l) => {
      const s = liftSeries(l.key)
      if (!s.length) return []
      const best = s.reduce((a, p) => (p.value > a.value ? p : a))
      return [{ label: `${l.label} e1RM`, value: `${fmt(weightOut(best.value, settings))} ${weightLabel(settings)}`, date: best.date }]
    }),
  ]

  const removeTest = async (t: TestEntry) => {
    await db.tests.delete(t.id!)
    toast('Test result deleted', async () => void (await db.tests.put(t)))
  }

  return (
    <div>
      <Card data-stagger className="flex items-center gap-3">
        <div className="flex-1">
          <div className="font-semibold">Athletic tests</div>
          <div className="text-sm text-muted">
            {last ? `Last tested ${formatDate(last)}${due.due ? ' · due now' : ` · next in ${28 - (due.days ?? 0)} days`}` : 'Every 4 weeks'}
          </div>
        </div>
        <Button onClick={() => setLogging(true)}>Log tests</Button>
      </Card>

      <div className="mt-3 space-y-3">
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
                  onTap={() => setEditing(t)}
                  actions={[
                    { label: 'Edit', onSelect: () => setEditing(t) },
                    {
                      label: 'Duplicate',
                      onSelect: async () => {
                        await db.tests.add({ date: t.date, key: t.key, value: t.value, ...(t.note ? { note: t.note } : {}) })
                        toast('Duplicated')
                      },
                    },
                    { label: 'Delete', danger: true, onSelect: () => removeTest(t) },
                  ]}
                  className="flex min-h-13 items-center gap-3 px-4 py-2"
                >
                  <div className="flex-1">
                    <div className="font-medium">{def.label}</div>
                    <div className="text-xs text-muted">
                      {formatDate(t.date)}
                      {t.note ? ` · ${t.note}` : ''}
                    </div>
                  </div>
                  {t.pr && <MedalIcon className="text-accent" aria-label="Personal record" />}
                  <div className="tabular font-semibold">{testFormat(def, t.value, settings)}</div>
                </LongPressRow>
              )
            })}
        </div>
      )}

      {logging && <TestDaySheet settings={settings} existing={tests} onClose={() => setLogging(false)} />}
      {editing && <EditTestSheet key={editing.id} entry={editing} settings={settings} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TestCard({ def, history, target, settings }: { def: TestDef; history: TestEntry[]; target: number | null; settings: Settings }) {
  const latest = history[history.length - 1]
  const prev = history[history.length - 2]
  const diff = latest && prev ? latest.value - prev.value : null
  const better = diff !== null && diff !== 0 && isBetter(def, latest.value, prev.value)
  const unit = testUnitLabel(def, settings)
  return (
    <Card data-stagger>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{def.label}</span>
        {target != null && <span className="text-sm text-muted">target {testFormat(def, target, settings)}</span>}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="tabular text-2xl font-bold">{latest ? testFormat(def, latest.value, settings) : '–'}</span>
        {diff !== null && (
          <span className={`tabular text-sm font-semibold ${diff === 0 || target == null ? 'text-muted' : better ? 'text-good' : 'text-bad'}`}>
            {diff > 0 ? '+' : diff < 0 ? '−' : '±'}
            {fmt(Math.abs(testOut(def, latest.value, settings) - testOut(def, prev.value, settings)), def.unit === 'sec' ? 2 : 1)}
            {unit === '%' ? '%' : ` ${unit}`} since last test
          </span>
        )}
      </div>
      {target != null && latest && (
        <div className="mt-2">
          <ProgressBar value={testProgress(def, latest.value, target)} />
          <div className="mt-1 text-xs text-muted">{Math.round(testProgress(def, latest.value, target) * 100)}% of elite target</div>
        </div>
      )}
    </Card>
  )
}

function TestDaySheet({ settings, existing, onClose }: { settings: Settings; existing: TestEntry[]; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(todayISO())
  const [values, setValues] = useState<Partial<Record<TestKey, string>>>({})
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState<TestEntry[] | null>(null)
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }

  const review = () => {
    const entries: TestEntry[] = []
    for (const def of TESTS) {
      const n = parseNum(values[def.key] ?? '')
      if (n === undefined) continue
      if (n <= 0) return toast(`${def.label} must be more than 0`)
      entries.push({ date, key: def.key, value: testIn(def, n, settings), ...(note.trim() ? { note: note.trim() } : {}) })
    }
    if (!date) return toast('Pick a date')
    if (!entries.length) return toast('Enter at least one result')
    setConfirm(entries)
  }

  const save = async (entries: TestEntry[]) => {
    const prs: string[] = []
    const withPR = entries.map((e) => {
      const def = TESTS.find((d) => d.key === e.key)!
      const prior = existing.filter((t) => t.key === e.key)
      const pr = def.key !== 'bodyWeight' && prior.length > 0 && prior.every((p) => isBetter(def, e.value, p.value))
      if (pr) prs.push(def.label)
      return { ...e, ...(pr ? { pr } : {}) }
    })
    await db.tests.bulkAdd(withPR)
    setConfirm(null)
    close()
    toast(prs.length ? `New personal record: ${prs.join(', ')}` : 'Tests saved')
  }

  return (
    <Sheet open={open} onClose={close} title="Log tests">
      <div className="space-y-3 pb-2">
        <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <p className="text-sm text-muted">Leave blank anything you didn't test.</p>
        {TESTS.map((def) => (
          <NumberInput
            key={def.key}
            label={def.label}
            suffix={testUnitLabel(def, settings)}
            value={values[def.key] ?? ''}
            onChange={(e) => setValues({ ...values, [def.key]: e.target.value })}
          />
        ))}
        <OptionalNote value={note} onChange={setNote} />
        <Button className="w-full" onClick={review}>
          Review and save
        </Button>
      </div>
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title="Save these results?">
        {confirm && (
          <div className="space-y-4 pb-2">
            <div className="space-y-1 rounded-2xl border border-line bg-surface p-4">
              <div className="text-sm text-muted">{formatDate(date)}</div>
              {confirm.map((e) => {
                const def = TESTS.find((d) => d.key === e.key)!
                return (
                  <div key={e.key} className="tabular flex justify-between gap-3">
                    <span>{def.label}</span>
                    <span className="font-semibold">{testFormat(def, e.value, settings)}</span>
                  </div>
                )
              })}
            </div>
            <div className="flex gap-2">
              <Button variant="soft" className="flex-1" onClick={() => setConfirm(null)}>
                Fix
              </Button>
              <Button className="flex-1" onClick={() => save(confirm)}>
                Save
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </Sheet>
  )
}

function EditTestSheet({ entry, settings, onClose }: { entry: TestEntry; settings: Settings; onClose: () => void }) {
  const toast = useToast()
  const def = TESTS.find((d) => d.key === entry.key)!
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(entry.date)
  const [value, setValue] = useState(String(testOut(def, entry.value, settings)))
  const [note, setNote] = useState(entry.note ?? '')
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title={`Edit ${def.label}`}>
      <div className="space-y-3 pb-2">
        <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <NumberInput label={def.label} suffix={testUnitLabel(def, settings)} value={value} onChange={(e) => setValue(e.target.value)} />
        <OptionalNote value={note} onChange={setNote} />
        <Button
          className="w-full"
          onClick={async () => {
            const n = parseNum(value)
            if (!n || n <= 0 || !date) return toast('Check the date and value')
            await db.tests.put({ ...entry, date, value: testIn(def, n, settings), note: note.trim() || undefined })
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
