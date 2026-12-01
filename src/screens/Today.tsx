import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, updateSettings } from '../db'
import type { PlanDay, Session, Settings, Weekday } from '../types'
import { jumpProgram, planMinutes, streak, testDue, weekSummary } from '../lib/calc'
import { daysBetween, formatClock, formatDate, mondayOf, todayISO, WEEK_ORDER, WEEKDAY_NAMES, weekdayOf } from '../lib/date'
import { elapsedOf, sessionFromPlan, updateSession } from '../lib/sessions'
import { exportBackup } from '../lib/backup'
import { BlockCard } from '../components/BlockCard'
import { FlameIcon, PauseIcon, PlayIcon } from '../components/icons'
import { Ring } from '../components/Ring'
import { Sheet } from '../components/Sheet'
import { ShowHow } from '../components/ShowHow'
import { useToast } from '../components/Toast'
import { Button, Card, NumberInput, OptionalNote } from '../components/ui'

interface Props {
  settings: Settings
  plan: PlanDay[]
  goTo: (tab: 'progress' | 'hoops') => void
}

const WEEK_MS = 7 * 86_400_000

export function Today({ settings, plan, goTo }: Props) {
  const today = todayISO()
  const toast = useToast()
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const hoops = useLiveQuery(() => db.hoops.toArray(), [])
  const tests = useLiveQuery(() => db.tests.toArray(), [])
  const [pickedDay, setPickedDay] = useState<Weekday | null>(null)
  const [switching, setSwitching] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const creating = useRef<Promise<number> | null>(null)
  const session = sessions?.find((s) => s.date === today)

  // Once the session exists (or was deleted from Log), forget the pending create.
  useEffect(() => {
    creating.current = null
  }, [session?.id])

  if (!sessions || !hoops || !tests) return null

  const planDay = plan.find((d) => d.weekday === (pickedDay ?? weekdayOf(today)))
  const shown: Session | null = session ?? (planDay ? sessionFromPlan(planDay, today) : null)
  const untouched = !session || session.blocks.every((b) => !b.done && b.sets.length === 0)

  const ensureSession = async (): Promise<number> => {
    if (session?.id) return session.id
    // Guard against two quick taps creating two sessions.
    creating.current ??= db.sessions.add(sessionFromPlan(planDay!, today)) as Promise<number>
    return creating.current
  }

  const switchTo = async (wd: Weekday) => {
    setSwitching(false)
    const day = plan.find((d) => d.weekday === wd)!
    if (session?.id) {
      const fresh = sessionFromPlan(day, today)
      await updateSession(session.id, (s) => {
        Object.assign(s, { title: fresh.title, kind: fresh.kind, plannedMinutes: fresh.plannedMinutes, blocks: fresh.blocks })
      })
    } else setPickedDay(wd)
  }

  const week = weekSummary(mondayOf(today), plan, sessions, hoops)
  const run = streak(plan, sessions, today)
  const jump = jumpProgram(settings, today)
  const due = testDue(tests, today)
  // Gentle weekly nudge: only once there's at least a week of data.
  const firstDate = [...sessions, ...hoops, ...tests].reduce<string | null>((a, x) => (!a || x.date < a ? x.date : a), null)
  const backupDue =
    firstDate !== null &&
    daysBetween(firstDate, today) >= 7 &&
    (!settings.lastBackupAt || Date.now() - settings.lastBackupAt > WEEK_MS) &&
    (!settings.backupNudgeDismissedAt || Date.now() - settings.backupNudgeDismissedAt > WEEK_MS)

  return (
    <div className="space-y-3">
      {due.due && (
        <button
          data-stagger
          onClick={() => goTo('progress')}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-left"
        >
          <span className="flex-1">
            <span className="block font-semibold">Test day</span>
            <span className="text-sm text-muted">
              {due.days === null ? 'Log your first athletic tests to set a baseline.' : `It's been ${due.days} days since your last tests.`}
            </span>
          </span>
          <span className="text-sm font-semibold text-accent">Log tests</span>
        </button>
      )}

      {backupDue && (
        <div data-stagger className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="flex-1 text-sm">
            <span className="font-semibold">Weekly backup.</span> <span className="text-muted">Save a copy of your data to Files.</span>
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

      <Card data-stagger>
        <div className="flex items-center gap-4">
          <Ring value={week.plannedSessions ? week.completedSessions / week.plannedSessions : 0} size={84} label="Sessions this week">
            <div>
              <div className="tabular text-xl leading-none font-bold">
                {week.completedSessions}/{week.plannedSessions}
              </div>
              <div className="text-[11px] text-muted">sessions</div>
            </div>
          </Ring>
          <Ring value={week.plannedMinutes ? week.trainedMinutes / week.plannedMinutes : 0} size={84} label="Minutes this week">
            <div>
              <div className="tabular text-xl leading-none font-bold">{week.trainedMinutes}</div>
              <div className="text-[11px] text-muted">of {week.plannedMinutes} min</div>
            </div>
          </Ring>
          <div className="min-w-0 flex-1 text-right">
            <div className="inline-flex items-center gap-1 text-accent">
              <FlameIcon width={20} height={20} />
              <span className="tabular text-2xl font-bold">{run}</span>
            </div>
            <div className="text-xs text-muted">session streak</div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-sm font-semibold">This week</span>
          <ShowHow lines={week.lines} />
        </div>
      </Card>

      <div data-stagger className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
        <div>
          <div className="text-sm text-muted">Jump program</div>
          <div className="font-semibold">
            {jump.phaseName} · week {jump.weekInPhase} of 4
          </div>
        </div>
        <div className="tabular text-sm text-muted">Week {jump.week}/12</div>
      </div>

      {shown && (
        <div data-stagger className="flex items-start justify-between gap-3 px-1 pt-2">
          <div className="min-w-0">
            <div className="text-sm text-muted">{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
            <h2 className="text-xl font-bold">{shown.title}</h2>
            <div className="text-sm text-muted">
              {shown.kind === 'rest' ? 'Recovery day' : `${shown.plannedMinutes} min planned`}
              {session?.completed && ' · Completed'}
            </div>
          </div>
          {untouched && (
            <button onClick={() => setSwitching(true)} className="min-h-10 shrink-0 rounded-lg bg-surface-2 px-3 text-sm font-semibold">
              Switch
            </button>
          )}
        </div>
      )}

      {shown?.kind === 'rest' && !session && (
        <Card data-stagger>
          <p className="text-muted">Rest day. Sleep, eat well and let your legs recover. Want to train anyway? Tap Switch to pick a session.</p>
        </Card>
      )}

      {shown && shown.kind !== 'rest' && (
        <>
          <SessionTimer session={session} ensureSession={ensureSession} />
          {shown.blocks.map((block, i) => (
            <BlockCard
              key={block.blockId + i}
              block={block}
              index={i}
              ensureSession={ensureSession}
              date={today}
              history={sessions}
              settings={settings}
              live
              onOpenHoops={() => goTo('hoops')}
            />
          ))}
          {!session?.completed && (
            <Button data-stagger className="w-full" onClick={() => setFinishing(true)}>
              Finish session
            </Button>
          )}
        </>
      )}

      <Sheet open={switching} onClose={() => setSwitching(false)} title="Do a different session today">
        <div className="flex flex-col gap-2 pb-2">
          {WEEK_ORDER.map((wd) => {
            const d = plan.find((p) => p.weekday === wd)!
            return (
              <button key={wd} onClick={() => switchTo(wd)} className="min-h-14 rounded-xl border border-line bg-surface px-4 py-2 text-left">
                <div className="font-semibold">{d.title}</div>
                <div className="text-sm text-muted">
                  {WEEKDAY_NAMES[wd]} · {d.kind === 'rest' ? 'Rest' : `${planMinutes(d)} min`}
                </div>
              </button>
            )
          })}
        </div>
      </Sheet>

      {finishing && <FinishSheet session={session} planned={shown?.plannedMinutes ?? 0} ensureSession={ensureSession} onClose={() => setFinishing(false)} />}
    </div>
  )
}

/** Session clock. Ticks in its own component so the rest of the page never redraws mid-tap. */
function SessionTimer({ session, ensureSession }: { session?: Session; ensureSession: () => Promise<number> }) {
  const [now, setNow] = useState(Date.now())
  const running = !!session?.timerStartedAt
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running])

  const toggle = async () => {
    const id = await ensureSession()
    await updateSession(id, (s) => {
      const n = Date.now()
      if (s.timerStartedAt) {
        s.elapsedMs += n - s.timerStartedAt
        s.timerStartedAt = null
        s.minutes = Math.round(s.elapsedMs / 60_000)
      } else s.timerStartedAt = n
    })
  }

  return (
    <div data-stagger className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
      {session?.completed && !running ? (
        <div className="flex-1">
          <div className="text-sm text-muted">Trained</div>
          <div className="tabular text-3xl font-bold">{session.minutes} min</div>
        </div>
      ) : (
        <div className="flex-1">
          <div className="text-sm text-muted">Session time</div>
          <div className="tabular text-3xl font-bold">{formatClock(session ? elapsedOf(session, now) : 0)}</div>
        </div>
      )}
      <button
        onClick={toggle}
        aria-label={running ? 'Pause session timer' : 'Start session timer'}
        className={`grid h-14 w-14 place-items-center rounded-full ${running ? 'bg-surface-2 text-ink' : 'bg-accent text-accent-ink'}`}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
    </div>
  )
}

function FinishSheet({
  session,
  planned,
  ensureSession,
  onClose,
}: {
  session?: Session
  planned: number
  ensureSession: () => Promise<number>
  onClose: () => void
}) {
  const toast = useToast()
  const timed = session ? Math.round(elapsedOf(session) / 60_000) : 0
  const [minutes, setMinutes] = useState(String(timed || planned))
  const [note, setNote] = useState(session?.note ?? '')
  const [open, setOpen] = useState(true)
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  return (
    <Sheet open={open} onClose={close} title="Finish session">
      <div className="space-y-4 pb-2">
        <p className="text-sm text-muted">
          {timed ? `The timer says ${timed} min.` : 'No timer was running, so this starts from the planned time.'} Adjust if needed.
        </p>
        <NumberInput label="Minutes trained" suffix="min" value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" />
        <OptionalNote value={note} onChange={setNote} />
        <Button
          className="w-full"
          onClick={async () => {
            const m = Math.max(0, Math.round(Number(minutes) || 0))
            const id = await ensureSession()
            await updateSession(id, (s) => {
              // Keep the clock in step with the confirmed minutes, in case the timer is restarted later.
              s.timerStartedAt = null
              s.elapsedMs = m * 60_000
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
