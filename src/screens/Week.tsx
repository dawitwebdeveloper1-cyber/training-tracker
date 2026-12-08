import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { PlanDay, Settings, WeekPlan, Weekday } from '../types'
import { applyProgram, formatMinutes, programWeek, totalMinutes } from '../lib/calc'
import { addDays, formatDate, mondayOf, todayISO, WEEKDAY_NAMES } from '../lib/date'
import { adjustWeek, baseWeek, cantGoDay, firstOpenDay, isRestDay, restoreWeek, saveWeek, weekDays, WEDNESDAY, type AdjustResult } from '../lib/week'
import { DroppedList, WeekDays } from '../components/WeekDays'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Button, Card } from '../components/ui'

interface Props {
  settings: Settings
  plan: PlanDay[]
  weeks: WeekPlan[]
  /** Open the day picker straight away (from the Today nudge). */
  pickFor: string | null
  onPicked: () => void
}

export function Week({ settings, plan, weeks, pickFor, onPicked }: Props) {
  const toast = useToast()
  const today = todayISO()
  const sessions = useLiveQuery(() => db.sessions.where('date').between(addDays(today, -7), addDays(today, 14), true, true).toArray(), [today])
  const [offset, setOffset] = useState(() => (pickFor && pickFor > mondayOf(today) ? 1 : 0))
  const [picking, setPicking] = useState(pickFor !== null)

  if (!sessions) return null
  const monday = addDays(mondayOf(today), offset * 7)
  const record = weeks.find((w) => w.monday === monday)
  const p = programWeek(settings, monday)
  // Shown as it will be done that week: the jump program changes sets and depth jumps.
  const days = weekDays(monday, plan, weeks).map((d) => ({ ...d, exercises: d.exercises.map((e) => applyProgram(e, p)) }))
  const done = new Set(sessions.filter((x) => x.completed).map((x) => x.date))
  const started = new Set(sessions.filter((x) => x.exercises.some((e) => e.done || e.logs.length)).map((x) => x.date))
  const training = days.filter((d) => !d.off && !isRestDay(d))
  const minutes = training.reduce((a, d) => a + totalMinutes(d.exercises), 0)

  const cantGo = async (date: string) => {
    const { result, undo } = await cantGoDay(date, plan, settings)
    const n = result.moves.length
    toast(
      `${WEEKDAY_NAMES[new Date(date + 'T00:00').getDay()]} off. ${n} part${n === 1 ? '' : 's'} moved${result.dropped.length ? `, ${result.dropped.length} dropped` : ''}.`,
      undo,
    )
  }

  const backToNormal = async () => {
    const previous = record
    await db.weeks.delete(monday)
    toast('Back to your normal plan', () => restoreWeek(monday, previous))
  }

  return (
    <div className="space-y-3">
      <Card data-stagger>
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setOffset((o) => Math.max(0, o - 1))}
            disabled={offset === 0}
            className="min-h-10 rounded-lg px-2 text-sm font-semibold text-accent disabled:opacity-0"
          >
            ← This week
          </button>
          <div className="text-center">
            <div className="font-semibold">
              {formatDate(monday, { month: 'short', day: 'numeric' })} – {formatDate(addDays(monday, 6), { month: 'short', day: 'numeric' })}
            </div>
            <div className="text-xs text-muted">
              Week {p.week} of 12 – {p.phaseName}
              {p.deload ? ' · Deload' : ''}
            </div>
          </div>
          <button
            onClick={() => setOffset((o) => Math.min(1, o + 1))}
            disabled={offset === 1}
            className="min-h-10 rounded-lg px-2 text-sm font-semibold text-accent disabled:opacity-0"
          >
            Next →
          </button>
        </div>
        <p className="mt-2 text-center text-sm text-muted">
          {training.length} training days · ~{formatMinutes(minutes)} planned{record ? ' · adjusted' : ''}
        </p>
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={() => setPicking(true)}>
            Pick my days
          </Button>
          {record && (
            <Button variant="soft" className="flex-1" onClick={backToNormal}>
              Normal plan
            </Button>
          )}
        </div>
      </Card>

      <div data-stagger>
        <WeekDays monday={monday} days={days} settings={settings} today={today} completedDates={done} startedDates={started} onCantGo={cantGo} />
      </div>
      {record && <DroppedList dropped={record.dropped} />}
      <p className="px-1 text-center text-xs text-muted">Wednesday is always off. Each new week starts from your normal plan.</p>

      {picking && (
        <DayPicker
          monday={monday}
          plan={plan}
          record={record}
          settings={settings}
          todayStarted={started.has(today)}
          onClose={() => {
            setPicking(false)
            onPicked()
          }}
        />
      )}
    </div>
  )
}

/** "Which days can you go this week?", then a preview of the rebuilt week with Confirm / Edit. */
interface PickerProps {
  monday: string
  plan: PlanDay[]
  record?: WeekPlan
  settings: Settings
  todayStarted: boolean
  onClose: () => void
}

function DayPicker({ monday, plan, record, settings, todayStarted, onClose }: PickerProps) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const base = baseWeek(plan)
  const firstOpen = firstOpenDay(monday, todayISO(), todayStarted)
  const current = record?.days ?? base
  const [canGo, setCanGo] = useState<boolean[]>(() => current.map((d) => !d.off))
  const [preview, setPreview] = useState<AdjustResult | null>(null)

  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }

  const build = () => {
    const cantGo = base.filter((d, i) => !isRestDay(d) && !canGo[i]).map((d) => d.weekday as Weekday)
    const result = adjustWeek(base, cantGo, firstOpen, settings, monday)
    // Days already gone stay as they were planned.
    for (let i = 0; i < Math.min(firstOpen, 7); i++) result.days[i] = current[i]
    setPreview(result)
  }

  return (
    <Sheet open={open} onClose={close} title={preview ? "Here's your week" : 'Which days can you go?'}>
      {!preview ? (
        <div className="space-y-4 pb-2">
          <p className="text-sm text-muted">
            {formatDate(monday, { month: 'short', day: 'numeric' })} – {formatDate(addDays(monday, 6), { month: 'short', day: 'numeric' })}. Turn off the days
            you can't make; the app moves their work to the days you can.
          </p>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {base.map((d, i) => {
              const past = i < firstOpen
              const wed = d.weekday === WEDNESDAY
              const rest = isRestDay(d)
              const on = canGo[i] && !rest
              return (
                <li key={d.weekday}>
                  <button
                    role="switch"
                    aria-checked={on}
                    aria-label={WEEKDAY_NAMES[d.weekday]}
                    disabled={past || rest}
                    onClick={() => setCanGo((c) => c.map((v, j) => (j === i ? !v : v)))}
                    className="flex min-h-15 w-full items-center gap-3 px-4 py-2 text-left disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{WEEKDAY_NAMES[d.weekday]}</span>
                      <span className="block truncate text-sm text-muted">
                        {wed ? 'Always off' : past ? (addDays(monday, i) === todayISO() ? 'Started today' : 'Already passed') : rest ? 'Rest day' : d.title}
                      </span>
                    </span>
                    {!rest && (
                      <span className={`relative h-8 w-13 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-accent' : 'bg-surface-2'}`}>
                        <span
                          className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-surface shadow transition-transform duration-200 ${on ? 'translate-x-5' : ''}`}
                        />
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          <Button className="w-full" onClick={build}>
            Build my week
          </Button>
        </div>
      ) : (
        <div className="space-y-3 pb-2">
          <p className="text-sm text-muted">
            {preview.moves.length
              ? `${preview.moves.length} part${preview.moves.length === 1 ? '' : 's'} moved. Moved work is highlighted.`
              : 'Nothing needed moving.'}
          </p>
          {preview.moves.length > 0 && (
            <ul className="space-y-1 rounded-2xl border border-line bg-surface p-4 text-sm">
              {preview.moves.map((m, i) => (
                <li key={i}>
                  <span className="font-medium">{m.label}</span>{' '}
                  <span className="text-muted">
                    {WEEKDAY_NAMES[m.from]} → {WEEKDAY_NAMES[m.to]} (~{m.minutes} min){m.maybe ? ', if you get an open net' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <DroppedList dropped={preview.dropped} />
          <WeekDays
            monday={monday}
            days={preview.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => applyProgram(e, programWeek(settings, monday))) }))}
            settings={settings}
          />
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => setPreview(null)}>
              Edit
            </Button>
            <Button
              className="flex-1"
              onClick={async () => {
                const previous = record
                await saveWeek(monday, preview)
                close()
                toast('Your week is set', () => restoreWeek(monday, previous))
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
