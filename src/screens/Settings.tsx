import { useRef, useState } from 'react'
import { db, updateSettings } from '../db'
import type { CourtStatus, LiftKey, Metric, Module, PlanDay, PlanExercise, Settings as SettingsT, TestKey, Weekday } from '../types'
import { LIFTS, TESTS } from '../seed'
import { formatMinutes, PHASES, programWeek, testOut, testUnitLabel, totalMinutes } from '../lib/calc'
import { formatDate, mondayOf, toISO, todayISO, WEEK_ORDER, WEEKDAY_NAMES } from '../lib/date'
import { exportBackup, parseBackup, restore, snapshot, type Backup } from '../lib/backup'
import { PALETTES } from '../lib/theme'
import { fmt, lengthIn, lengthLabel, lengthOut, parseNum, weightIn } from '../lib/units'
import { uid } from '../lib/uid'
import { MODULE_ORDER, MODULES, WEDNESDAY } from '../lib/week'
import { ChevronIcon, PlusIcon } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Button, Card, Label, NumberInput, Segmented, SectionTitle, TextInput } from '../components/ui'

interface Props {
  open: boolean
  onClose: () => void
  settings: SettingsT
  plan: PlanDay[]
}

export function Settings({ open, onClose, settings, plan }: Props) {
  const toast = useToast()
  const [editDay, setEditDay] = useState<PlanDay | null>(null)
  const [targetsOpen, setTargetsOpen] = useState(false)
  const [pendingImport, setPendingImport] = useState<Backup | null>(null)
  const [name, setName] = useState(settings.appName)
  const fileRef = useRef<HTMLInputElement>(null)
  const p = programWeek(settings, todayISO())

  // Reads the stored value inside the transaction, so two quick taps (phase, then week) can't overwrite each other.
  const setProgram = (change: { phase?: number; weekInPhase?: number }) =>
    db.transaction('rw', db.settings, async () => {
      const stored = await db.settings.get('settings')
      if (!stored) return
      const today = todayISO()
      const current = programWeek(stored, today)
      const phase = change.phase ?? current.phase
      const week = change.weekInPhase ?? current.weekInPhase
      await db.settings.update('settings', { programWeek: phase * 4 + week, programAnchorMonday: mondayOf(today) })
    })

  const setDayFlag = (field: 'courtDays' | 'gymDays' | 'schoolDays', wd: Weekday, value: CourtStatus | boolean) =>
    db.settings
      .where('id')
      .equals('settings')
      .modify((s) => {
        const list = [...(s[field] as (CourtStatus | boolean)[])]
        list[wd] = value
        ;(s[field] as (CourtStatus | boolean)[]) = list
      })

  const setNumber = (patch: (n: number) => Partial<SettingsT>, raw: string, min = 1) => {
    const n = parseNum(raw)
    if (n !== undefined && n >= min) void updateSettings(patch(Math.round(n)))
  }

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="pb-4">
        <SectionTitle>App name</SectionTitle>
        <Card className="space-y-2">
          <TextInput
            aria-label="App name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              const v = name.trim() || 'Hoops Lab'
              setName(v)
              if (v !== settings.appName) void updateSettings({ appName: v })
            }}
          />
          <p className="text-xs text-muted">Shown in the app and the opening. The home-screen label keeps the name it had when you added it.</p>
        </Card>

        <SectionTitle>Units</SectionTitle>
        <Card className="space-y-3">
          <Segmented
            value={settings.weightUnit}
            options={[
              { value: 'lbs', label: 'Pounds (lb)' },
              { value: 'kg', label: 'Kilograms (kg)' },
            ]}
            onChange={(weightUnit) => updateSettings({ weightUnit })}
          />
          <Segmented
            value={settings.lengthUnit}
            options={[
              { value: 'in', label: 'Inches' },
              { value: 'cm', label: 'Centimetres' },
            ]}
            onChange={(lengthUnit) => updateSettings({ lengthUnit })}
          />
        </Card>

        <SectionTitle>Appearance</SectionTitle>
        <Card className="space-y-3">
          <Segmented
            value={settings.appearance}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            onChange={(appearance) => updateSettings({ appearance })}
          />
          <div className="grid grid-cols-4 gap-2">
            {PALETTES.map((pal) => (
              <button
                key={pal.key}
                onClick={() => updateSettings({ palette: pal.key })}
                className={`flex flex-col items-center gap-1 rounded-xl border-2 py-2 ${settings.palette === pal.key ? 'border-ink' : 'border-transparent'}`}
                aria-pressed={settings.palette === pal.key}
              >
                <span className="h-8 w-8 rounded-full" style={{ background: pal.swatch }} />
                <span className="text-xs font-medium">{pal.label}</span>
              </button>
            ))}
          </div>
        </Card>

        <SectionTitle>12-week jump program</SectionTitle>
        <Card className="space-y-4">
          <div>
            <Label>Phase</Label>
            <Segmented
              value={String(p.phase)}
              options={PHASES.map((ph, i) => ({ value: String(i), label: ph }))}
              onChange={(v) => setProgram({ phase: Number(v) })}
            />
          </div>
          <div>
            <Label>Week in phase</Label>
            <Segmented
              value={String(p.weekInPhase)}
              options={[1, 2, 3, 4].map((w) => ({ value: String(w), label: w === 4 ? 'Wk 4 (deload)' : `Wk ${w}` }))}
              onChange={(v) => setProgram({ weekInPhase: Number(v) })}
            />
            <p className="mt-1 text-xs text-muted">Now: week {p.week} of 12. Moves forward each Monday; after week 12 it starts again at Base.</p>
          </div>
        </Card>

        <SectionTitle>Days</SectionTitle>
        <Card className="space-y-1">
          <div className="grid grid-cols-[3.5rem_1fr_3rem_3.5rem] items-center gap-2 pb-1 text-xs font-medium text-muted">
            <span />
            <span>Court</span>
            <span className="text-center">Gym</span>
            <span className="text-center">School</span>
          </div>
          {WEEK_ORDER.map((wd) => (
            <div key={wd} className="grid grid-cols-[3.5rem_1fr_3rem_3.5rem] items-center gap-2">
              <span className="text-sm font-semibold">{WEEKDAY_NAMES[wd].slice(0, 3)}</span>
              {wd === WEDNESDAY ? (
                <span className="col-span-2 text-sm text-muted">Always off</span>
              ) : (
                <>
                  <Segmented
                    value={settings.courtDays[wd]}
                    options={[
                      { value: 'yes', label: 'Yes' },
                      { value: 'maybe', label: 'Maybe' },
                      { value: 'no', label: 'No' },
                    ]}
                    onChange={(v) => setDayFlag('courtDays', wd, v)}
                  />
                  <input
                    type="checkbox"
                    aria-label={`${WEEKDAY_NAMES[wd]} gym day`}
                    className="mx-auto h-6 w-6 accent-[var(--accent)]"
                    checked={settings.gymDays[wd]}
                    onChange={(e) => setDayFlag('gymDays', wd, e.target.checked)}
                  />
                </>
              )}
              <input
                type="checkbox"
                aria-label={`${WEEKDAY_NAMES[wd]} school day`}
                className="mx-auto h-6 w-6 accent-[var(--accent)]"
                checked={settings.schoolDays[wd]}
                onChange={(e) => setDayFlag('schoolDays', wd, e.target.checked)}
              />
            </div>
          ))}
          <p className="pt-2 text-xs text-muted">
            Used when the week is rebuilt: court work only goes on court days (Maybe = only if nothing better), gym work only on gym days.
          </p>
          <div className="flex gap-2 pt-2">
            <NumberInput
              label="School day max"
              suffix="min"
              inputMode="numeric"
              defaultValue={String(settings.schoolDayMaxMin)}
              onBlur={(e) => setNumber((n) => ({ schoolDayMaxMin: n }), e.target.value, 15)}
            />
            <NumberInput
              label="Weekend max"
              suffix="min"
              inputMode="numeric"
              defaultValue={String(settings.weekendMaxMin)}
              onBlur={(e) => setNumber((n) => ({ weekendMaxMin: n }), e.target.value, 15)}
            />
          </div>
        </Card>

        <SectionTitle>Daily goals</SectionTitle>
        <Card className="flex gap-2">
          {(['pushups', 'pullups', 'situps'] as const).map((k) => (
            <NumberInput
              key={k}
              label={{ pushups: 'Push-ups', pullups: 'Pull-ups', situps: 'Sit-ups' }[k]}
              inputMode="numeric"
              defaultValue={String(settings.dailyGoals[k])}
              onBlur={(e) => setNumber((n) => ({ dailyGoals: { ...settings.dailyGoals, [k]: n } }), e.target.value)}
            />
          ))}
        </Card>

        <SectionTitle>Weekly plan</SectionTitle>
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {WEEK_ORDER.map((wd) => {
            const d = plan.find((x) => x.weekday === wd)
            if (!d) return null
            return (
              <button key={wd} onClick={() => setEditDay(d)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
                <div className="flex-1">
                  <div className="text-sm text-muted">{WEEKDAY_NAMES[wd]}</div>
                  <div className="font-medium">{d.title}</div>
                </div>
                <span className="tabular text-sm text-muted">{d.exercises.length ? `~${formatMinutes(totalMinutes(d.exercises))}` : 'Rest'}</span>
                <ChevronIcon className="text-muted" />
              </button>
            )
          })}
        </div>

        <SectionTitle>Test goals</SectionTitle>
        <button onClick={() => setTargetsOpen(true)} className="flex min-h-14 w-full items-center rounded-2xl border border-line bg-surface px-4 text-left">
          <span className="flex-1 font-medium">Edit your goal for each test</span>
          <ChevronIcon className="text-muted" />
        </button>

        <SectionTitle>Backup</SectionTitle>
        <Card className="space-y-3">
          <p className="text-sm text-muted">
            Your data lives only on this phone. Export a backup file now and then (save it to Files or iCloud Drive).
            {settings.lastBackupAt ? ` Last backup: ${formatDate(toISO(new Date(settings.lastBackupAt)))}.` : ' No backup yet.'}
          </p>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={async () => {
                await exportBackup()
                toast('Backup file saved')
              }}
            >
              Export
            </Button>
            <Button variant="soft" className="flex-1" onClick={() => fileRef.current?.click()}>
              Import
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                setPendingImport(parseBackup(await file.text()))
              } catch (err) {
                toast((err as Error).message)
              }
            }}
          />
        </Card>
        <p className="mt-6 text-center text-xs text-muted">Works offline. No account, no ads, nothing leaves this phone.</p>
      </div>

      <Sheet open={pendingImport !== null} onClose={() => setPendingImport(null)} title="Restore this backup?">
        {pendingImport && (
          <div className="space-y-4 pb-2">
            <p className="text-muted">
              Backup from {new Date(pendingImport.exportedAt).toLocaleString()}: {pendingImport.sessions.length} sessions, {pendingImport.tests.length} test
              results, {pendingImport.daily.length} days of daily reps. It replaces what's on this phone now. You can undo right after.
            </p>
            <div className="flex gap-2">
              <Button variant="soft" className="flex-1" onClick={() => setPendingImport(null)}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={async () => {
                  const data = pendingImport
                  setPendingImport(null)
                  const before = await snapshot()
                  try {
                    await restore(data)
                    toast('Backup restored', () => restore(before))
                  } catch {
                    toast("Couldn't restore that file. Nothing was changed.")
                  }
                }}
              >
                Restore
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      {editDay && <PlanDayEditor key={editDay.weekday} day={editDay} onClose={() => setEditDay(null)} />}
      {targetsOpen && <TargetsEditor settings={settings} onClose={() => setTargetsOpen(false)} />}
    </Sheet>
  )
}

const METRICS: { value: Metric; label: string }[] = [
  { value: 'weightReps', label: 'Weight × reps' },
  { value: 'reps', label: 'Reps' },
  { value: 'time', label: 'Time (lower is better)' },
  { value: 'hold', label: 'Hold time' },
  { value: 'height', label: 'Height / reach' },
  { value: 'distance', label: 'Distance' },
  { value: 'check', label: 'Tick off' },
]

const selectCls = 'h-12 w-full rounded-xl border border-line bg-surface px-2 text-ink'

function PlanDayEditor({ day, onClose }: { day: PlanDay; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [d, setD] = useState<PlanDay>(() => structuredClone(day))
  const [moveTo, setMoveTo] = useState<Record<string, Weekday>>({})
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  const set = (i: number, patch: Partial<PlanExercise>) => setD((x) => ({ ...x, exercises: x.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) }))
  const int = (v: string) => Math.max(0, parseInt(v || '0', 10) || 0)
  const move = (i: number, by: number) =>
    setD((x) => {
      const list = [...x.exercises]
      const [e] = list.splice(i, 1)
      list.splice(i + by, 0, e)
      return { ...x, exercises: list }
    })
  const remove = (i: number) => {
    const removed = d.exercises[i]
    setD((x) => ({ ...x, exercises: x.exercises.filter((_, j) => j !== i) }))
    toast(`Removed ${removed.name || 'exercise'}`, () => setD((x) => ({ ...x, exercises: [...x.exercises.slice(0, i), removed, ...x.exercises.slice(i)] })))
  }

  const save = async () => {
    if (d.exercises.some((e) => !e.name.trim())) return toast('Give every exercise a name')
    const moving = d.exercises.filter((e) => moveTo[e.id] !== undefined && moveTo[e.id] !== d.weekday)
    const staying = d.exercises.filter((e) => !moving.includes(e))
    await db.transaction('rw', db.plan, async () => {
      await db.plan.put({ ...d, title: d.title.trim() || WEEKDAY_NAMES[d.weekday], exercises: staying })
      for (const e of moving) {
        const target = await db.plan.get(moveTo[e.id])
        if (target) await db.plan.put({ ...target, exercises: [...target.exercises, e] })
      }
    })
    close()
    toast(moving.length ? `Saved. ${moving.length} moved to another day.` : 'Plan saved. Sessions already logged keep their old exercises.')
  }

  return (
    <Sheet open={open} onClose={close} title={WEEKDAY_NAMES[day.weekday]}>
      <div className="space-y-3 pb-2">
        <TextInput label="Title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        {d.exercises.map((e, i) => {
          const fixed = e.minutes != null
          return (
            <Card key={e.id} className="space-y-2">
              <TextInput label="Exercise" value={e.name} onChange={(ev) => set(i, { name: ev.target.value })} />
              <Segmented
                value={fixed ? 'time' : 'sets'}
                options={[
                  { value: 'sets', label: 'Sets × reps' },
                  { value: 'time', label: 'Fixed minutes' },
                ]}
                onChange={(v) =>
                  set(
                    i,
                    v === 'time' ? { minutes: 10, sets: 0, metric: 'check' } : { minutes: undefined, sets: 3, reps: '10', metric: 'weightReps', restSec: 75 },
                  )
                }
              />
              {fixed ? (
                <NumberInput
                  label="Minutes"
                  suffix="min"
                  inputMode="numeric"
                  value={String(e.minutes)}
                  onChange={(ev) => set(i, { minutes: int(ev.target.value) })}
                />
              ) : (
                <>
                  <div className="flex gap-2">
                    <NumberInput label="Sets" inputMode="numeric" value={String(e.sets)} onChange={(ev) => set(i, { sets: int(ev.target.value) })} />
                    <TextInput label="Reps" value={e.reps} className="min-w-0 flex-1" onChange={(ev) => set(i, { reps: ev.target.value })} />
                    <NumberInput
                      label="Rest"
                      suffix="s"
                      inputMode="numeric"
                      value={String(e.restSec)}
                      onChange={(ev) => set(i, { restSec: int(ev.target.value) })}
                    />
                  </div>
                  <label className="block">
                    <Label>Log as</Label>
                    <select value={e.metric} onChange={(ev) => set(i, { metric: ev.target.value as Metric })} className={selectCls}>
                      {METRICS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {e.metric === 'weightReps' && (
                    <label className="block">
                      <Label>Main lift (charts and 1RM)</Label>
                      <select
                        value={e.liftKey ?? ''}
                        onChange={(ev) => set(i, { liftKey: (ev.target.value || undefined) as LiftKey | undefined })}
                        className={selectCls}
                      >
                        <option value="">No, accessory</option>
                        {LIFTS.map((l) => (
                          <option key={l.key} value={l.key}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              <div className="flex gap-2">
                <label className="block flex-1">
                  <Label>Part of the week</Label>
                  <select value={e.module} onChange={(ev) => set(i, { module: ev.target.value as Module })} className={selectCls}>
                    {MODULE_ORDER.map((m) => (
                      <option key={m} value={m}>
                        {MODULES[m].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block flex-1">
                  <Label>Day</Label>
                  <select
                    value={moveTo[e.id] ?? d.weekday}
                    onChange={(ev) => setMoveTo({ ...moveTo, [e.id]: Number(ev.target.value) as Weekday })}
                    className={selectCls}
                  >
                    {WEEK_ORDER.map((wd) => (
                      <option key={wd} value={wd}>
                        {WEEKDAY_NAMES[wd]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {!fixed && (
                <label className="flex min-h-11 items-center justify-between">
                  <span className="text-sm font-medium">Leg lift ("leave ~2 reps in the tank")</span>
                  <input
                    type="checkbox"
                    className="h-6 w-6 accent-[var(--accent)]"
                    checked={!!e.legLift}
                    onChange={(ev) => set(i, { legLift: ev.target.checked || undefined })}
                  />
                </label>
              )}
              <div className="flex gap-2">
                <Button variant="soft" className="flex-1" disabled={i === 0} onClick={() => move(i, -1)}>
                  Up
                </Button>
                <Button variant="soft" className="flex-1" disabled={i === d.exercises.length - 1} onClick={() => move(i, 1)}>
                  Down
                </Button>
                <Button variant="danger" className="flex-1" onClick={() => remove(i)}>
                  Remove
                </Button>
              </div>
            </Card>
          )
        })}
        <Button
          variant="soft"
          className="w-full"
          onClick={() =>
            setD({
              ...d,
              exercises: [
                ...d.exercises,
                {
                  id: uid(),
                  name: '',
                  sets: 3,
                  reps: '10',
                  metric: 'weightReps',
                  restSec: 75,
                  module: d.exercises[d.exercises.length - 1]?.module ?? 'lightUpper',
                },
              ],
            })
          }
        >
          <PlusIcon /> Add exercise
        </Button>
        <p className="text-center text-sm text-muted">Estimated ~{formatMinutes(totalMinutes(d.exercises))}</p>
        <Button className="w-full" onClick={save}>
          Save {WEEKDAY_NAMES[day.weekday]}
        </Button>
      </div>
    </Sheet>
  )
}

function TargetsEditor({ settings, onClose }: { settings: SettingsT; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [values, setValues] = useState<Record<TestKey, string>>(
    () =>
      Object.fromEntries(TESTS.map((t) => [t.key, settings.targets[t.key] != null ? String(testOut(t, settings.targets[t.key]!, settings)) : ''])) as Record<
        TestKey,
        string
      >,
  )
  const [reach, setReach] = useState(settings.standingReach != null ? fmt(lengthOut(settings.standingReach, settings), 2) : '')
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title="Test goals">
      <div className="space-y-3 pb-2">
        <p className="text-sm text-muted">Type your own goal for each test. Leave one blank to just track it.</p>
        {TESTS.map((t) => (
          <NumberInput
            key={t.key}
            label={t.label}
            suffix={testUnitLabel(t, settings)}
            value={values[t.key]}
            onChange={(e) => setValues({ ...values, [t.key]: e.target.value })}
          />
        ))}
        <NumberInput label="Standing reach (for approach vertical)" suffix={lengthLabel(settings)} value={reach} onChange={(e) => setReach(e.target.value)} />
        <Button
          className="w-full"
          onClick={async () => {
            const targets = { ...settings.targets }
            for (const t of TESTS) {
              const n = parseNum(values[t.key])
              if (n !== undefined && n <= 0) return toast(`${t.label} goal must be more than 0`)
              targets[t.key] = n === undefined ? null : t.unit === 'length' ? lengthIn(n, settings) : t.unit === 'weight' ? weightIn(n, settings) : n
            }
            const r = parseNum(reach)
            await updateSettings({ targets, standingReach: r && r > 0 ? lengthIn(r, settings) : null })
            close()
            toast('Goals saved')
          }}
        >
          Save goals
        </Button>
      </div>
    </Sheet>
  )
}
