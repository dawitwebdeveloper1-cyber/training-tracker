import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, updateSettings } from '../db'
import type { Session, Settings, WeekPlan, PlanDay } from '../types'
import { dayLimit, formatMinutes, minutesHow, programWeek, retestDue, totalMinutes } from '../lib/calc'
import { daysBetween, formatDate, mondayOf, todayISO, WEEKDAY_NAMES, weekdayOf } from '../lib/date'
import { sessionFromPlan, updateSession } from '../lib/sessions'
import { exportBackup } from '../lib/backup'
import { decideSwap, makeSwapRound } from '../lib/rotation'
import { cantGoDay, checkInWeek, dayIndex, isRestDay, weekDays } from '../lib/week'
import { ExerciseCard } from '../components/ExerciseCard'
import { Sheet } from '../components/Sheet'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, Card, NumberInput, OptionalNote } from '../components/ui'

interface Props {
  settings: Settings
  plan: PlanDay[]
  weeks: WeekPlan[]
  goTo: (tab: 'week' | 'daily') => void
  pickWeek: (monday: string) => void
  openTestDay: () => void
}

const WEEK_MS = 7 * 86_400_000

export function Today({ settings, plan, weeks, goTo, pickWeek, openTestDay }: Props) {
  const today = todayISO()
  const toast = useToast()
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const tests = useLiveQuery(() => db.tests.toArray(), [])
  const [finishing, setFinishing] = useState(false)
  const creating = useRef<Promise<number> | null>(null)
  const session = sessions?.find((s) => s.date === today)

  // Once the session exists (or was deleted), forget the pending create.
  useEffect(() => {
    creating.current = null
  }, [session?.id])

  // Every 4 weeks: make this phase's swap suggestions once.
  useEffect(() => {
    const round = makeSwapRound(plan, settings, today)
    if (round) void updateSettings({ swaps: round })
  }, [plan, settings, today])

  if (!sessions || !tests) return null

  const p = programWeek(settings, today)
  const monday = mondayOf(today)
  const day = weekDays(monday, plan, weeks)[dayIndex(weekdayOf(today))]
  const off = !!day.off && !session
  const rest = isRestDay(day) && !session
  const shown: Session | null = off || rest ? null : (session ?? sessionFromPlan(day, today, settings))
  // The jump program is already applied: sessionFromPlan does it once, when the day's session is made.
  const exercises = shown?.exercises ?? []
  const est = totalMinutes(exercises)
  const limit = dayLimit(weekdayOf(today), settings)
  const untouched = !session || session.exercises.every((e) => !e.done && e.logs.length === 0)

  const ensureSession = async (): Promise<number> => {
    if (session?.id) return session.id
    // Guard against two quick taps creating two sessions.
    creating.current ??= db.sessions.add(sessionFromPlan(day, today, settings)) as Promise<number>
    return creating.current
  }

  const cantGo = async () => {
    const { result, undo } = await cantGoDay(today, plan, settings)
    if (session?.id && untouched) await db.sessions.delete(session.id)
    const n = result.moves.length
    toast(`Today off. ${n} part${n === 1 ? '' : 's'} moved${result.dropped.length ? `, ${result.dropped.length} dropped (see Week)` : ''}.`, undo)
  }

  const checkIn = checkInWeek(new Date(), weeks)
  const swaps = settings.swaps?.phaseStart === p.phaseStart ? settings.swaps.items.map((x, i) => ({ ...x, i })).filter((x) => x.status === 'pending') : []
  const firstDate = [...sessions, ...tests].reduce<string | null>((a, x) => (!a || x.date < a ? x.date : a), null)
  const backupDue =
    firstDate !== null &&
    daysBetween(firstDate, today) >= 7 &&
    (!settings.lastBackupAt || Date.now() - settings.lastBackupAt > WEEK_MS) &&
    (!settings.backupNudgeDismissedAt || Date.now() - settings.backupNudgeDismissedAt > WEEK_MS)

  return (
    <div className="space-y-3">
      <button data-stagger onClick={() => goTo('week')} className="flex w-full items-center justify-between rounded-2xl bg-ink px-4 py-3 text-left text-bg">
        <span className="text-lg font-bold">
          Week {p.week} of 12 – {p.phaseName}
        </span>
        {p.deload && <span className="rounded-lg bg-accent px-2 py-1 text-xs font-bold text-accent-ink">Deload</span>}
      </button>

      {tests.length === 0 && (
        <button data-stagger onClick={openTestDay} className="w-full rounded-xl border border-dashed border-line px-3 py-2 text-left text-sm text-muted">
          Baseline not tested yet. <span className="font-semibold text-accent">Start Test Day</span>
        </button>
      )}
      {retestDue(settings, today, tests) && (
        <button data-stagger onClick={openTestDay} className="flex w-full items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-left">
          <span className="flex-1 text-sm">
            <span className="block font-semibold">Retest before the deload</span>
            <span className="text-muted">End of the {p.phaseName} phase. Test now to see what it did.</span>
          </span>
          <span className="text-sm font-semibold text-accent">Test Day</span>
        </button>
      )}
      {checkIn && (
        <div data-stagger className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="flex-1 text-sm">
            <span className="font-semibold">Which days can you go {checkIn > monday ? 'next week' : 'this week'}?</span>
          </span>
          <button className="min-h-10 rounded-lg bg-surface-2 px-3 text-sm font-semibold" onClick={() => pickWeek(checkIn)}>
            Pick days
          </button>
        </div>
      )}
      {swaps.length > 0 && (
        <Card data-stagger>
          <div className="font-semibold">Accessory swaps</div>
          <p className="text-sm text-muted">New phase, fresh accessories. Main lifts stay the same.</p>
          <ul className="mt-2 space-y-2">
            {swaps.map((x) => (
              <li key={x.i} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-sm">
                  {x.from} → <span className="font-semibold">{x.to}</span>
                </span>
                <button className="min-h-10 rounded-lg px-3 text-sm text-muted" onClick={() => decideSwap(x.i, false)}>
                  Skip
                </button>
                <button
                  className="min-h-10 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink"
                  onClick={async () => {
                    await decideSwap(x.i, true)
                    toast(`${x.from} is now ${x.to} in your plan`)
                  }}
                >
                  Approve
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {backupDue && (
        <div data-stagger className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="flex-1 text-sm">
            <span className="font-semibold">Weekly backup.</span> <span className="text-muted">Save a copy to Files.</span>
          </span>
          <button className="min-h-10 px-2 text-sm text-muted" onClick={() => updateSettings({ backupNudgeDismissedAt: Date.now() })}>
            Later
          </button>
          <button
            className="min-h-10 rounded-lg bg-surface-2 px-3 text-sm font-semibold"
            onClick={async () => {
              await exportBackup()
              toast('Backup saved')
            }}
          >
            Back up
          </button>
        </div>
      )}

      <div data-stagger className="px-1 pt-2">
        <div className="text-sm text-muted">{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h2 className="text-2xl font-bold">{off ? "Can't go today" : rest ? 'Rest day' : shown!.title}</h2>
        {shown && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-semibold">Est. {formatMinutes(est)}</span>
            {session?.completed && <span className="font-semibold text-good">Completed · {session.minutes} min</span>}
            <ShowHow lines={minutesHow(exercises)} />
          </div>
        )}
        {shown && est > limit && settings.schoolDays[weekdayOf(today)] && (
          <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
            Over {limit / 60} hours on a school day ({formatMinutes(est)}). Trim an accessory or two to protect homework time.
          </p>
        )}
      </div>

      {off && (
        <Card data-stagger>
          <p className="text-muted">You marked today as a day you can't go. Its work moved to the rest of the week.</p>
          <Button variant="soft" className="mt-3 w-full" onClick={() => goTo('week')}>
            See the week
          </Button>
        </Card>
      )}
      {rest && (
        <Card data-stagger>
          <p className="text-muted">{WEEKDAY_NAMES[weekdayOf(today)]} is a rest day. Only your daily push-ups, pull-ups and sit-ups.</p>
          <Button variant="soft" className="mt-3 w-full" onClick={() => goTo('daily')}>
            Go to Daily
          </Button>
        </Card>
      )}

      {shown &&
        exercises.map((e, i) => (
          <ExerciseCard key={e.exId + i} exercise={e} index={i} ensureSession={ensureSession} date={today} history={sessions} settings={settings} live />
        ))}

      {shown && (
        <div data-stagger className="flex gap-2 pt-1">
          {untouched && (
            <Button variant="soft" className="flex-1" onClick={cantGo}>
              Can't go today
            </Button>
          )}
          {!session?.completed && (
            <Button className="flex-1" onClick={() => setFinishing(true)}>
              Finish session
            </Button>
          )}
        </div>
      )}

      {finishing && <FinishSheet session={session} estimate={est} ensureSession={ensureSession} onClose={() => setFinishing(false)} />}
    </div>
  )
}

function FinishSheet({
  session,
  estimate,
  ensureSession,
  onClose,
}: {
  session?: Session
  estimate: number
  ensureSession: () => Promise<number>
  onClose: () => void
}) {
  const toast = useToast()
  const firstAt = session?.exercises.flatMap((e) => e.logs.map((l) => l.at)).reduce((a, b) => Math.min(a, b), Infinity) ?? Infinity
  const sinceFirst = Number.isFinite(firstAt) ? Math.round((Date.now() - firstAt) / 60_000) : null
  const [minutes, setMinutes] = useState(String(estimate))
  const [note, setNote] = useState(session?.note ?? '')
  const [open, setOpen] = useState(true)
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title="Finish session">
      <div className="space-y-4 pb-2">
        <NumberInput label="Minutes trained" suffix="min" value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" />
        <div className="flex flex-wrap gap-2 text-sm">
          <button className="min-h-10 rounded-lg bg-surface-2 px-3" onClick={() => setMinutes(String(estimate))}>
            Estimate: {estimate} min
          </button>
          {sinceFirst !== null && sinceFirst > 0 && (
            <button className="min-h-10 rounded-lg bg-surface-2 px-3" onClick={() => setMinutes(String(sinceFirst))}>
              Since first set: {sinceFirst} min
            </button>
          )}
        </div>
        <OptionalNote value={note} onChange={setNote} />
        <Button
          className="w-full"
          onClick={async () => {
            const m = Math.max(0, Math.round(Number(minutes) || 0))
            const id = await ensureSession()
            await updateSession(id, (s) => {
              s.minutes = m
              s.completed = true
              s.note = note.trim() || undefined
            })
            close()
            toast('Session complete. Nice work.')
          }}
        >
          Save and finish
        </Button>
      </div>
    </Sheet>
  )
}
