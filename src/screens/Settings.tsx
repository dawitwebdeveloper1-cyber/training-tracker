import { useRef, useState } from 'react'
import { db, updateSettings } from '../db'
import type { DayKind, LiftKey, Metric, PlanBlock, PlanDay, Settings as SettingsT, TestKey } from '../types'
import { LIFTS, TESTS } from '../seed'
import { JUMP_PHASES, jumpProgram, planMinutes, testOut, testUnitLabel } from '../lib/calc'
import { formatDate, mondayOf, toISO, todayISO, WEEK_ORDER, WEEKDAY_NAMES } from '../lib/date'
import { exportBackup, parseBackup, restore, snapshot, type Backup } from '../lib/backup'
import { PALETTES } from '../lib/theme'
import { lengthIn, parseNum, weightIn } from '../lib/units'
import { uid } from '../lib/uid'
import { ChevronIcon, MinusIcon, PlusIcon } from '../components/icons'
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
  const fileRef = useRef<HTMLInputElement>(null)
  const jump = jumpProgram(settings, todayISO())

  const nudgeRest = (by: number) =>
    db.settings
      .where('id')
      .equals('settings')
      .modify((s) => {
        s.restSeconds = Math.min(600, Math.max(15, s.restSeconds + by))
      })

  // Reads the stored value inside the transaction, so two quick taps (phase, then week) can't overwrite each other.
  const setJump = (change: { phase?: number; weekInPhase?: number }) =>
    db.transaction('rw', db.settings, async () => {
      const stored = await db.settings.get('settings')
      if (!stored) return
      const today = todayISO()
      const current = jumpProgram(stored, today)
      const phase = change.phase ?? current.phase
      const week = change.weekInPhase ?? current.weekInPhase
      await db.settings.update('settings', { jumpWeek: phase * 4 + week, jumpAnchorMonday: mondayOf(today) })
    })

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="pb-4">
        <SectionTitle>Units</SectionTitle>
        <Card className="space-y-3">
          <Segmented
            value={settings.weightUnit}
            options={[
              { value: 'lbs', label: 'Pounds (lbs)' },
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
            {PALETTES.map((p) => (
              <button
                key={p.key}
                onClick={() => updateSettings({ palette: p.key })}
                className={`flex flex-col items-center gap-1 rounded-xl border-2 py-2 ${settings.palette === p.key ? 'border-ink' : 'border-transparent'}`}
                aria-pressed={settings.palette === p.key}
              >
                <span className="h-8 w-8 rounded-full" style={{ background: p.swatch }} />
                <span className="text-xs font-medium">{p.label}</span>
              </button>
            ))}
          </div>
        </Card>

        <SectionTitle>Training</SectionTitle>
        <Card className="space-y-4">
          <div>
            <Label>Jump program phase</Label>
            <Segmented
              value={String(jump.phase)}
              options={JUMP_PHASES.map((p, i) => ({ value: String(i), label: p }))}
              onChange={(v) => setJump({ phase: Number(v) })}
            />
          </div>
          <div>
            <Label>Week in phase</Label>
            <Segmented
              value={String(jump.weekInPhase)}
              options={[1, 2, 3, 4].map((w) => ({ value: String(w), label: `Week ${w}` }))}
              onChange={(v) => setJump({ weekInPhase: Number(v) })}
            />
            <p className="mt-1 text-xs text-muted">Moves forward each Monday. After week 12 it starts again at Base.</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">Rest timer</span>
            <div className="flex items-center gap-2">
              <button aria-label="Shorter rest" className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2" onClick={() => nudgeRest(-15)}>
                <MinusIcon />
              </button>
              <span className="tabular w-16 text-center font-semibold">{settings.restSeconds}s</span>
              <button aria-label="Longer rest" className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2" onClick={() => nudgeRest(15)}>
                <PlusIcon />
              </button>
            </div>
          </div>
        </Card>

        <SectionTitle>Weekly plan</SectionTitle>
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {WEEK_ORDER.map((wd) => {
            const d = plan.find((p) => p.weekday === wd)
            if (!d) return null
            return (
              <button key={wd} onClick={() => setEditDay(d)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
                <div className="flex-1">
                  <div className="text-sm text-muted">{WEEKDAY_NAMES[wd]}</div>
                  <div className="font-medium">{d.title}</div>
                </div>
                <span className="tabular text-sm text-muted">{d.kind === 'rest' ? 'Rest' : `${planMinutes(d)} min`}</span>
                <ChevronIcon className="text-muted" />
              </button>
            )
          })}
        </div>

        <SectionTitle>Elite targets</SectionTitle>
        <button onClick={() => setTargetsOpen(true)} className="flex min-h-14 w-full items-center rounded-2xl border border-line bg-surface px-4 text-left">
          <span className="flex-1 font-medium">Edit test targets</span>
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
        <p className="mt-6 text-center text-xs text-muted">Works offline. No account, nothing leaves this device.</p>
      </div>

      <Sheet open={pendingImport !== null} onClose={() => setPendingImport(null)} title="Restore this backup?">
        {pendingImport && (
          <div className="space-y-4 pb-2">
            <p className="text-muted">
              Backup from {new Date(pendingImport.exportedAt).toLocaleString()}: {pendingImport.sessions.length} sessions, {pendingImport.hoops.length} hoops
              sessions, {pendingImport.tests.length} test results. It replaces what's on this phone now. You can undo right after.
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
  { value: 'check', label: 'Tick off' },
  { value: 'weightReps', label: 'Weight × reps' },
  { value: 'reps', label: 'Reps' },
  { value: 'time', label: 'Time (s)' },
  { value: 'height', label: 'Height' },
  { value: 'count', label: 'Count' },
]

function PlanDayEditor({ day, onClose }: { day: PlanDay; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [d, setD] = useState<PlanDay>(() => structuredClone(day))
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  const setBlock = (i: number, patch: Partial<PlanBlock>) => setD({ ...d, blocks: d.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) })
  const move = (i: number, by: number) => {
    const blocks = [...d.blocks]
    const [b] = blocks.splice(i, 1)
    blocks.splice(i + by, 0, b)
    setD({ ...d, blocks })
  }
  const removeBlock = (i: number) => {
    const removed = d.blocks[i]
    setD((x) => ({ ...x, blocks: x.blocks.filter((_, j) => j !== i) }))
    toast(`Removed ${removed.name || 'block'}`, () => setD((x) => ({ ...x, blocks: [...x.blocks.slice(0, i), removed, ...x.blocks.slice(i)] })))
  }

  return (
    <Sheet open={open} onClose={close} title={WEEKDAY_NAMES[day.weekday]}>
      <div className="space-y-3 pb-2">
        <TextInput label="Title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <Segmented<DayKind>
          value={d.kind}
          options={[
            { value: 'gym', label: 'Gym' },
            { value: 'court', label: 'Court' },
            { value: 'rest', label: 'Rest' },
          ]}
          onChange={(kind) => setD({ ...d, kind })}
        />
        {d.blocks.map((b, i) => (
          <Card key={b.id} className="space-y-2">
            <TextInput label="Exercise or block" value={b.name} onChange={(e) => setBlock(i, { name: e.target.value })} />
            <TextInput label="Details" value={b.detail} placeholder="e.g. 4 × 5" onChange={(e) => setBlock(i, { detail: e.target.value })} />
            <div className="flex gap-2">
              <NumberInput
                label="Minutes"
                suffix="min"
                inputMode="numeric"
                value={String(b.minutes)}
                onChange={(e) => setBlock(i, { minutes: Math.max(0, parseInt(e.target.value || '0', 10) || 0) })}
              />
              <label className="block flex-1">
                <Label>Log as</Label>
                <select
                  value={b.metric}
                  onChange={(e) => setBlock(i, { metric: e.target.value as Metric })}
                  className="h-12 w-full rounded-xl border border-line bg-surface px-2 text-ink"
                >
                  {METRICS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {b.metric === 'weightReps' && (
              <label className="block">
                <Label>Counts toward lift chart</Label>
                <select
                  value={b.liftKey ?? ''}
                  onChange={(e) => setBlock(i, { liftKey: (e.target.value || undefined) as LiftKey | undefined })}
                  className="h-12 w-full rounded-xl border border-line bg-surface px-2 text-ink"
                >
                  <option value="">None</option>
                  {LIFTS.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex gap-2">
              <Button variant="soft" className="flex-1" disabled={i === 0} onClick={() => move(i, -1)}>
                Up
              </Button>
              <Button variant="soft" className="flex-1" disabled={i === d.blocks.length - 1} onClick={() => move(i, 1)}>
                Down
              </Button>
              <Button variant="danger" className="flex-1" onClick={() => removeBlock(i)}>
                Remove
              </Button>
            </div>
          </Card>
        ))}
        <Button
          variant="soft"
          className="w-full"
          onClick={() => setD({ ...d, blocks: [...d.blocks, { id: uid(), name: '', detail: '', minutes: 10, metric: 'check' }] })}
        >
          <PlusIcon /> Add block
        </Button>
        <p className="text-center text-sm text-muted">Total {planMinutes(d)} min</p>
        <Button
          className="w-full"
          onClick={async () => {
            if (d.blocks.some((b) => !b.name.trim())) return toast('Give every block a name')
            await db.plan.put({ ...d, title: d.title.trim() || WEEKDAY_NAMES[d.weekday] })
            close()
            toast('Plan saved. Sessions already logged keep their old blocks.')
          }}
        >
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
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title="Elite targets">
      <div className="space-y-3 pb-2">
        <p className="text-sm text-muted">Leave a target blank to just track the number.</p>
        {TESTS.map((t) => (
          <NumberInput
            key={t.key}
            label={t.label}
            suffix={testUnitLabel(t, settings)}
            value={values[t.key]}
            onChange={(e) => setValues({ ...values, [t.key]: e.target.value })}
          />
        ))}
        <Button
          className="w-full"
          onClick={async () => {
            const targets = { ...settings.targets }
            for (const t of TESTS) {
              const n = parseNum(values[t.key])
              if (n !== undefined && n <= 0) return toast(`${t.label} target must be more than 0`)
              targets[t.key] = n === undefined ? null : t.unit === 'length' ? lengthIn(n, settings) : t.unit === 'weight' ? weightIn(n, settings) : n
            }
            await updateSettings({ targets })
            close()
            toast('Targets saved')
          }}
        >
          Save targets
        </Button>
      </div>
    </Sheet>
  )
}
