import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { HoopsSession, Zone } from '../types'
import { shooting, zonePct } from '../lib/calc'
import { formatClock, formatDate, todayISO } from '../lib/date'
import { fmt } from '../lib/units'
import { LineChart } from '../components/LineChart'
import { LongPressRow } from '../components/LongPress'
import { PauseIcon, PlayIcon } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, Card, Empty, NumberInput, OptionalNote, SectionTitle, Stepper, TextInput } from '../components/ui'

type Draft = Omit<HoopsSession, 'id' | 'updatedAt'> & { timerStartedAt?: number | null; elapsedMs?: number }

const DRAFT_KEY = 'tt-hoops-draft'
const ZONES = [
  { key: 'rim', label: 'Rim' },
  { key: 'mid', label: 'Mid-range' },
  { key: 'three', label: 'Three' },
] as const

const blank = (): Draft => ({
  date: todayISO(),
  minutes: 0,
  rim: { makes: 0, attempts: 0 },
  mid: { makes: 0, attempts: 0 },
  three: { makes: 0, attempts: 0 },
  suicides: 0,
  note: '',
  timerStartedAt: null,
  elapsedMs: 0,
})

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    return d ? { ...blank(), ...d } : blank()
  } catch {
    return blank()
  }
}

export function Hoops() {
  const toast = useToast()
  const list = useLiveQuery(() => db.hoops.orderBy('date').reverse().toArray(), [])
  const [formKey, setFormKey] = useState(0)
  const [editing, setEditing] = useState<HoopsSession | null>(null)

  if (!list) return null
  const recent = list.slice(0, 10)
  const overall = shooting(recent)
  const series = [...list]
    .reverse()
    .map((h) => ({ date: h.date, value: shooting([h]).pct }))
    .filter((p): p is { date: string; value: number } => p.value !== null)

  return (
    <div>
      <HoopsForm
        key={formKey}
        live
        submitLabel="Save hoops session"
        onSave={async (h) => {
          await db.hoops.add(h)
          localStorage.removeItem(DRAFT_KEY)
          setFormKey((k) => k + 1)
          toast('Hoops session saved')
        }}
      />

      {recent.length > 0 && (
        <>
          <SectionTitle>{recent.length === 1 ? 'Shooting, last session' : `Shooting, last ${recent.length} sessions`}</SectionTitle>
          <Card data-stagger>
            <div className="flex items-baseline justify-between">
              <span className="tabular text-3xl font-bold">{overall.pct === null ? '–' : `${fmt(overall.pct)}%`}</span>
              <span className="text-sm text-muted">
                {overall.makes}/{overall.attempts} made
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              {overall.zones.map((z, i) => (
                <div key={z.zone} className="rounded-xl bg-surface-2 py-2">
                  <div className="text-xs text-muted">{ZONES[i].label}</div>
                  <div className="tabular font-semibold">{zonePct(z.makes, z.attempts)}</div>
                </div>
              ))}
            </div>
            <ShowHow lines={overall.lines} />
            {series.length > 1 && <LineChart points={series} label="Shooting percentage over time" format={(v) => `${Math.round(v)}%`} />}
          </Card>
        </>
      )}

      <SectionTitle>History</SectionTitle>
      {list.length === 0 ? (
        <Empty>No hoops sessions yet.</Empty>
      ) : (
        <div data-stagger className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {list.map((h) => {
            const sh = shooting([h])
            return (
              <LongPressRow
                key={h.id}
                menuTitle={`Hoops · ${formatDate(h.date)}`}
                onTap={() => setEditing(h)}
                actions={[
                  { label: 'Edit', onSelect: () => setEditing(h) },
                  {
                    label: 'Duplicate',
                    onSelect: async () => {
                      const { id: _id, ...copy } = h
                      void _id
                      await db.hoops.add({ ...copy, updatedAt: Date.now() })
                      toast('Duplicated')
                    },
                  },
                  {
                    label: 'Delete',
                    danger: true,
                    onSelect: async () => {
                      await db.hoops.delete(h.id!)
                      toast('Hoops session deleted', async () => void (await db.hoops.put(h)))
                    },
                  },
                ]}
                className="flex min-h-14 items-center gap-3 px-4 py-2"
              >
                <div className="flex-1">
                  <div className="font-semibold">{formatDate(h.date)}</div>
                  <div className="text-sm text-muted">
                    {h.minutes} min · {sh.makes}/{sh.attempts}
                    {h.suicides ? ` · ${h.suicides} suicides` : ''}
                  </div>
                </div>
                <div className="tabular text-lg font-bold">{sh.pct === null ? '–' : `${Math.round(sh.pct)}%`}</div>
              </LongPressRow>
            )
          })}
        </div>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Edit hoops session">
        {editing && (
          <HoopsForm
            key={editing.id}
            initial={editing}
            submitLabel="Save changes"
            onSave={async (h) => {
              await db.hoops.put({ ...h, id: editing.id })
              setEditing(null)
              toast('Hoops session updated')
            }}
          />
        )}
      </Sheet>
    </div>
  )
}

interface FormProps {
  initial?: HoopsSession
  /** Live = the court form: keeps a draft and has a timer. */
  live?: boolean
  submitLabel: string
  onSave: (h: Omit<HoopsSession, 'id'>) => Promise<void>
}

export function HoopsForm({ initial, live = false, submitLabel, onSave }: FormProps) {
  const toast = useToast()
  const [d, setD] = useState<Draft>(() => (live ? loadDraft() : { ...blank(), ...initial, note: initial?.note ?? '' }))
  const [confirming, setConfirming] = useState(false)
  const [adjust, setAdjust] = useState(false)
  const [now, setNow] = useState(Date.now())

  // Never lose a court session: the draft is saved on every change.
  useEffect(() => {
    if (live) localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
  }, [d, live])

  useEffect(() => {
    if (!d.timerStartedAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [d.timerStartedAt])

  const elapsed = (d.elapsedMs ?? 0) + (d.timerStartedAt ? now - d.timerStartedAt : 0)
  type ZoneKey = (typeof ZONES)[number]['key']
  const setZone = (key: ZoneKey, z: Zone) => setD((x) => ({ ...x, [key]: z }))
  // Updater form so rapid taps always build on the latest count.
  const shot = (key: ZoneKey, made: boolean) => setD((x) => ({ ...x, [key]: { makes: x[key].makes + (made ? 1 : 0), attempts: x[key].attempts + 1 } }))
  const sh = shooting([d as HoopsSession])
  const hasShots = sh.attempts > 0 || d.suicides > 0 || d.minutes > 0

  const toggleTimer = () => {
    const n = Date.now()
    setNow(n)
    setD((x) => {
      if (x.timerStartedAt) {
        const ms = (x.elapsedMs ?? 0) + n - x.timerStartedAt
        return { ...x, timerStartedAt: null, elapsedMs: ms, minutes: Math.round(ms / 60_000) }
      }
      return { ...x, timerStartedAt: n }
    })
  }

  return (
    <div className="space-y-3">
      <Card data-stagger className="space-y-3">
        <div className="flex items-end gap-2">
          <TextInput label="Date" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} className="flex-1" />
          <NumberInput
            label="Minutes"
            suffix="min"
            inputMode="numeric"
            value={d.minutes ? String(d.minutes) : ''}
            onChange={(e) => setD({ ...d, minutes: Math.max(0, parseInt(e.target.value || '0', 10) || 0) })}
          />
        </div>
        {live && (
          <div className="flex items-center gap-3">
            <span className="tabular flex-1 text-2xl font-bold">{formatClock(elapsed)}</span>
            <button
              onClick={toggleTimer}
              aria-label={d.timerStartedAt ? 'Pause hoops timer' : 'Start hoops timer'}
              className={`grid h-12 w-12 place-items-center rounded-full ${d.timerStartedAt ? 'bg-surface-2' : 'bg-accent text-accent-ink'}`}
            >
              {d.timerStartedAt ? <PauseIcon /> : <PlayIcon />}
            </button>
          </div>
        )}
      </Card>

      <Card data-stagger className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Shooting</h2>
          <button onClick={() => setAdjust((a) => !a)} className="min-h-10 text-sm font-medium text-accent">
            {adjust ? 'Done adjusting' : 'Adjust numbers'}
          </button>
        </div>
        {ZONES.map(({ key, label }) => {
          const z = d[key]
          return (
            <div key={key}>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="font-medium">{label}</span>
                <span className="tabular text-sm text-muted">
                  <span className="text-base font-semibold text-ink">
                    {z.makes}/{z.attempts}
                  </span>{' '}
                  · {zonePct(z.makes, z.attempts)}
                </span>
              </div>
              {adjust ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-12 text-sm text-muted">Made</span>
                    <Stepper label={`${label} made`} value={z.makes} onChange={(m) => setZone(key, { makes: m, attempts: Math.max(m, z.attempts) })} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-12 text-sm text-muted">Tried</span>
                    <Stepper label={`${label} attempts`} value={z.attempts} min={z.makes} onChange={(a) => setZone(key, { ...z, attempts: a })} />
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => shot(key, false)} className="min-h-14 flex-1 rounded-xl bg-surface-2 text-base font-semibold">
                    Miss
                  </button>
                  <button onClick={() => shot(key, true)} className="min-h-14 flex-1 rounded-xl bg-accent text-base font-semibold text-accent-ink">
                    Make
                  </button>
                </div>
              )}
            </div>
          )
        })}
        <div className="flex items-baseline justify-between border-t border-line pt-3">
          <span className="text-sm text-muted">This session</span>
          <span className="tabular text-xl font-bold">{sh.pct === null ? '–' : `${fmt(sh.pct)}%`}</span>
        </div>
        <ShowHow lines={sh.lines} />
      </Card>

      <Card data-stagger className="flex items-center justify-between gap-3">
        <span className="font-semibold">Suicides</span>
        <Stepper label="suicides" value={d.suicides} onChange={(v) => setD((x) => ({ ...x, suicides: v }))} />
      </Card>

      <div data-stagger>
        <OptionalNote value={d.note ?? ''} onChange={(note) => setD({ ...d, note })} />
      </div>

      <Button
        data-stagger
        className="w-full"
        disabled={!hasShots}
        onClick={() => {
          if (!d.date) return toast('Pick a date')
          setConfirming(true)
        }}
      >
        {submitLabel}
      </Button>

      <Sheet open={confirming} onClose={() => setConfirming(false)} title="Save this hoops session?">
        <div className="space-y-4 pb-2">
          <div className="space-y-1 rounded-2xl border border-line bg-surface p-4">
            <div className="text-sm text-muted">
              {formatDate(d.date)} · {d.minutes} min
            </div>
            {ZONES.map(({ key, label }) => (
              <div key={key} className="tabular flex justify-between">
                <span>{label}</span>
                <span className="font-semibold">
                  {d[key].makes}/{d[key].attempts}
                </span>
              </div>
            ))}
            <div className="tabular flex justify-between">
              <span>Suicides</span>
              <span className="font-semibold">{d.suicides}</span>
            </div>
            <div className="tabular flex justify-between border-t border-line pt-1 text-lg font-bold">
              <span>Shooting</span>
              <span>{sh.pct === null ? '–' : `${fmt(sh.pct)}%`}</span>
            </div>
          </div>
          {d.timerStartedAt && <p className="text-sm text-muted">The timer is still running; saving stops it.</p>}
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => setConfirming(false)}>
              Fix
            </Button>
            <Button
              className="flex-1"
              onClick={async () => {
                setConfirming(false)
                const minutes = d.timerStartedAt ? Math.round(elapsed / 60_000) : d.minutes
                const { timerStartedAt: _t, elapsedMs: _e, ...rest } = d
                void _t
                void _e
                await onSave({ ...rest, minutes, note: d.note?.trim() || undefined, updatedAt: Date.now() })
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
