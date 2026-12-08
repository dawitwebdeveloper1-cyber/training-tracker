import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, updateSettings } from '../db'
import type { Settings, TestEntry } from '../types'
import { TESTS, type TestDef } from '../seed'
import { bestE1rmSet, bestOf, e1rm, e1rmHow, isBetter, testFormat, testHistory, testOut, testUnitLabel, toGo } from '../lib/calc'
import { addDays, formatDate, todayISO } from '../lib/date'
import { fmt, lengthIn, lengthLabel, lengthOut, parseNum, weightIn, weightLabel, weightOut } from '../lib/units'
import { CheckIcon, ChevronIcon, CloseIcon } from '../components/icons'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, NumberInput, TextInput } from '../components/ui'

/** Display value typed by the user → canonical unit. */
export function testIn(def: TestDef, v: number, s: Settings): number {
  if (def.unit === 'length') return lengthIn(v, s)
  if (def.unit === 'weight') return weightIn(v, s)
  return v
}

/** Test Day: every test with how-to instructions, 2–3 tries each, best one saved. */
export function TestDay({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const tests = useLiveQuery(() => db.tests.toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.where('date').aboveOrEqual(addDays(todayISO(), -42)).toArray(), [])
  const [date, setDate] = useState(todayISO())
  const [open, setOpen] = useState<string | null>(null)
  const [saved, setSaved] = useState<Set<string>>(new Set())

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-label="Test Day">
      <div className="mx-auto max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 py-2">
          <h1 className="text-2xl font-bold">Test Day</h1>
          <button
            onClick={onClose}
            aria-label="Close Test Day"
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-muted"
          >
            <CloseIcon width={20} height={20} />
          </button>
        </div>
        <p className="text-sm text-muted">Warm up well. Take each test 2–3 times and the best one is saved. Skip anything you're not testing today.</p>
        <div className="mt-3">
          <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="mt-3 space-y-2">
          {tests &&
            sessions &&
            TESTS.map((def) => (
              <TestRow
                key={def.key}
                def={def}
                date={date}
                settings={settings}
                history={testHistory(tests, def.key)}
                recentSet={
                  def.liftKey ? bestE1rmSet(sessions.flatMap((s) => s.exercises.filter((e) => e.liftKey === def.liftKey).flatMap((e) => e.logs))) : null
                }
                isOpen={open === def.key}
                done={saved.has(def.key)}
                onToggle={() => setOpen(open === def.key ? null : def.key)}
                onSaved={() => {
                  setSaved((s) => new Set(s).add(def.key))
                  const next = TESTS[TESTS.indexOf(def) + 1]
                  setOpen(next?.key ?? null)
                }}
              />
            ))}
        </div>
        <Button variant="soft" className="mt-4 w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}

interface RowProps {
  def: TestDef
  date: string
  settings: Settings
  history: TestEntry[]
  recentSet: ReturnType<typeof bestE1rmSet>
  isOpen: boolean
  done: boolean
  onToggle: () => void
  onSaved: () => void
}

function TestRow({ def, date, settings: s, history, recentSet, isOpen, done, onToggle, onSaved }: RowProps) {
  const toast = useToast()
  const [tries, setTries] = useState(['', '', ''])
  const [weight, setWeight] = useState(recentSet?.set.weight ? fmt(weightOut(recentSet.set.weight, s), 2) : '')
  const [reps, setReps] = useState(recentSet?.set.reps ? String(recentSet.set.reps) : '')
  const [reach, setReach] = useState(s.standingReach != null ? fmt(lengthOut(s.standingReach, s), 2) : '')
  const unit = testUnitLabel(def, s)
  const prevBest = bestOf(
    def,
    history.map((h) => h.value),
  )
  const target = s.targets[def.key]

  // Typed values in canonical units.
  const nums = tries.map((t) => parseNum(t)).filter((n): n is number => n !== undefined && n > 0)
  const w = parseNum(weight)
  const r = parseNum(reps)
  let value: number | undefined
  let canonTries: number[] = []
  if (def.kind === 'e1rm') value = w && w > 0 && r && r >= 1 ? e1rm(weightIn(w, s), Math.round(r)) : undefined
  else {
    canonTries = (def.kind === 'single' ? nums.slice(0, 1) : nums).map((n) => testIn(def, n, s))
    value = bestOf(def, canonTries)
  }

  const save = async () => {
    if (value === undefined) return toast(def.kind === 'e1rm' ? 'Enter the weight and reps' : 'Enter at least one try')
    if (!date) return toast('Pick a date')
    const pr = def.key !== 'bodyWeight' && prevBest !== undefined && isBetter(def, value, prevBest)
    const entry: TestEntry = {
      date,
      key: def.key,
      value,
      tries: def.kind === 'e1rm' ? [value] : canonTries,
      ...(def.kind === 'e1rm' ? { weight: weightIn(w!, s), reps: Math.round(r!) } : {}),
      ...(pr ? { pr: true } : {}),
    }
    const id = await db.tests.add(entry)
    if (def.key === 'approachTouch') {
      const reachIn = parseNum(reach)
      if (reachIn && reachIn > 0) await updateSettings({ standingReach: lengthIn(reachIn, s) })
    }
    toast(
      pr ? `New PR! ${def.label}: ${testFormat(def, value, s)}` : `${def.label} saved: ${testFormat(def, value, s)}`,
      async () => void (await db.tests.delete(id)),
    )
    setTries(['', '', ''])
    onSaved()
  }

  return (
    <div className="rounded-2xl border border-line bg-surface">
      <button onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left" aria-expanded={isOpen}>
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${done ? 'bg-accent text-accent-ink' : 'border-2 border-line text-transparent'}`}
        >
          <CheckIcon width={16} height={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{def.label}</span>
          <span className="block text-xs text-muted">
            {prevBest !== undefined ? `Best ${testFormat(def, prevBest, s)}` : 'Not tested yet'}
            {target != null ? ` · Goal ${testFormat(def, target, s)}` : ''}
          </span>
        </span>
        <ChevronIcon className={`shrink-0 text-muted transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
      </button>
      {isOpen && (
        <div className="space-y-3 border-t border-line p-4">
          <p className="text-sm leading-relaxed">{def.how}</p>
          {def.kind === 'e1rm' ? (
            <>
              {recentSet && (
                <p className="text-xs text-muted">
                  Filled in from your best recent set: {fmt(weightOut(recentSet.set.weight!, s), 1)} {weightLabel(s)} × {recentSet.set.reps}.
                </p>
              )}
              <div className="flex gap-2">
                <NumberInput label="Weight" suffix={weightLabel(s)} value={weight} onChange={(e) => setWeight(e.target.value)} />
                <NumberInput label="Reps" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
              </div>
            </>
          ) : def.kind === 'single' ? (
            <NumberInput label={def.label} suffix={unit} value={tries[0]} onChange={(e) => setTries([e.target.value, '', ''])} />
          ) : (
            <div className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <NumberInput
                  key={i}
                  label={`Try ${i + 1}`}
                  suffix={unit === 'reps' ? undefined : unit}
                  inputMode={def.unit === 'reps' ? 'numeric' : 'decimal'}
                  value={tries[i]}
                  onChange={(e) => setTries(tries.map((t, j) => (j === i ? e.target.value : t)))}
                />
              ))}
            </div>
          )}
          {def.key === 'approachTouch' && (
            <NumberInput label="Your standing reach (optional)" suffix={lengthLabel(s)} value={reach} onChange={(e) => setReach(e.target.value)} />
          )}

          {value !== undefined && (
            <div className="rounded-xl bg-surface-2 p-3">
              <div className="text-sm text-muted">{def.kind === 'tries' && nums.length > 1 ? 'Best try (saved)' : 'Result'}</div>
              <div className="tabular text-2xl font-bold">{testFormat(def, value, s)}</div>
              {def.key === 'approachTouch' && parseNum(reach) ? (
                <div className="tabular text-sm">
                  Approach vertical = {fmt(testOut(def, value, s), 2)} − {fmt(parseNum(reach)!, 2)} ={' '}
                  <span className="font-semibold">
                    {(testOut(def, value, s) - parseNum(reach)!).toFixed(2)} {unit}
                  </span>
                </div>
              ) : null}
              {prevBest !== undefined && (
                <div className={`text-sm font-semibold ${isBetter(def, value, prevBest) ? 'text-good' : 'text-muted'}`}>
                  {isBetter(def, value, prevBest) ? 'New PR' : 'Not a PR'} (best {testFormat(def, prevBest, s)})
                </div>
              )}
              {target != null && <div className="text-sm text-muted">{goalLine(def, value, target, s)}</div>}
              {def.kind === 'e1rm' && w && r ? <ShowHow lines={e1rmHow(weightIn(w, s), Math.round(r), s)} /> : null}
              {def.kind === 'tries' && nums.length > 1 && (
                <ShowHow
                  lines={[
                    `Tries: ${nums.map((n) => fmt(n, 2)).join(', ')} ${unit}`,
                    `${def.higherIsBetter ? 'Highest' : 'Lowest'} = ${testFormat(def, value, s)}`,
                  ]}
                />
              )}
            </div>
          )}
          <Button className="w-full" onClick={save}>
            Save {def.short}
          </Button>
          {history.length > 0 && <p className="text-xs text-muted">Last tested {formatDate(history[history.length - 1].date)}.</p>}
        </div>
      )}
    </div>
  )
}

export function goalLine(def: TestDef, value: number, target: number, s: Settings): string {
  const g = toGo(def, value, target, s)
  return g.reached ? `Goal reached (${testFormat(def, target, s)})` : `${g.left.toFixed(2)} ${testUnitLabel(def, s)} to go to ${testFormat(def, target, s)}`
}
