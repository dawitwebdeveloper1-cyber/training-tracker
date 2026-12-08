import { useState } from 'react'
import type { LoggedSet, Session, SessionExercise, Settings } from '../types'
import { bestE1rmSet, describeSet, e1rmHow, lastTimeFor } from '../lib/calc'
import { formatDate, WEEKDAY_NAMES } from '../lib/date'
import { deleteSet, saveSet, updateSession } from '../lib/sessions'
import { fmt, weightLabel, weightOut } from '../lib/units'
import { uid } from '../lib/uid'
import { CheckIcon, MedalIcon, PlusIcon } from './icons'
import { useStartRest } from './RestTimer'
import { emptyValues, SetInputs, setFromValues, valuesFromSet, type SetValues } from './SetInputs'
import { Sheet } from './Sheet'
import { ShowHow } from './ShowHow'
import { useToast } from './Toast'
import { Button } from './ui'

interface Props {
  exercise: SessionExercise
  index: number
  /** Returns the stored session id, creating the session first if needed. */
  ensureSession: () => Promise<number>
  date: string
  history: Session[]
  settings: Settings
  /** Logging right now: starts the rest timer after each set. */
  live: boolean
}

const restLabel = (sec: number) => (sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec}s`)

export function ExerciseCard({ exercise: e, index, ensureSession, date, history, settings, live }: Props) {
  const toast = useToast()
  const startRest = useStartRest()
  const [slot, setSlot] = useState<number | null>(null)
  const [values, setValues] = useState<SetValues>(emptyValues)

  const fixed = e.minutes != null || e.sets <= 0
  const last = fixed ? null : lastTimeFor(e, history, date)
  const best = e.liftKey ? bestE1rmSet(e.logs) : null
  const slots = Math.max(e.sets, e.logs.length)

  const toggleDone = async () => {
    const id = await ensureSession()
    await updateSession(id, (s) => {
      s.exercises[index].done = !s.exercises[index].done
    })
  }

  const commit = async (set: LoggedSet, rest: boolean) => {
    const id = await ensureSession()
    const pr = await saveSet(id, index, set)
    if (pr) toast(`New PR: ${e.name} ${describeSet(set, e.metric, settings)}`)
    if (rest && live) startRest(e.restSec, e.name)
  }

  const openSlot = (i: number) => {
    const existing = e.logs[i]
    if (!existing && e.metric === 'check') return void commit({ id: uid(), at: Date.now() }, true)
    const prefill = existing ?? e.logs[i - 1] ?? last?.logs[Math.min(i, (last?.logs.length ?? 1) - 1)]
    setValues(valuesFromSet(prefill, settings))
    setSlot(i)
  }

  const save = async () => {
    if (slot === null) return
    const fields = setFromValues(values, e.metric, settings)
    if (!fields) return toast('Fill in the numbers first')
    const existing = e.logs[slot]
    setSlot(null)
    await commit({ id: existing?.id ?? uid(), at: existing?.at ?? Date.now(), ...fields }, !existing)
  }

  const remove = async () => {
    const existing = slot !== null ? e.logs[slot] : undefined
    setSlot(null)
    if (!existing) return
    const id = await ensureSession()
    toast('Set deleted', await deleteSet(id, index, existing.id))
  }

  return (
    <div data-stagger className={`rounded-2xl border border-line bg-surface p-3 ${e.done ? 'opacity-75' : ''}`}>
      <div className="flex items-start gap-3">
        <button
          onClick={toggleDone}
          aria-label={e.done ? `Mark ${e.name} not done` : `Mark ${e.name} done`}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 transition-colors ${
            e.done ? 'border-accent bg-accent text-accent-ink' : 'border-line text-transparent'
          }`}
        >
          <CheckIcon />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className={`font-semibold ${e.done ? 'text-muted line-through decoration-1' : ''}`}>{e.name}</span>
            <span className="tabular shrink-0 text-sm font-semibold">{fixed ? `${e.minutes ?? 0} min` : `${e.sets} × ${e.reps}`}</span>
          </div>
          {e.movedFrom !== undefined && (
            <span className="mt-0.5 inline-block rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent">
              moved from {WEEKDAY_NAMES[e.movedFrom]}
            </span>
          )}
          {!fixed && (
            <div className="text-xs text-muted">
              Rest {restLabel(e.restSec)}
              {last && (
                <>
                  {' · '}
                  <span className="text-ink">
                    Last ({formatDate(last.date, { month: 'short', day: 'numeric' })}): {last.logs.map((l) => describeSet(l, e.metric, settings)).join(', ')}
                  </span>
                </>
              )}
            </div>
          )}
          {e.legLift && <p className="mt-1 text-xs font-semibold text-accent">Leave ~2 reps in the tank.</p>}
          {e.phaseNote && <p className="mt-1 text-xs font-medium text-ink">{e.phaseNote}</p>}
          {e.note && <p className="mt-0.5 text-xs text-muted">{e.note}</p>}
        </div>
      </div>

      {!fixed && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Array.from({ length: slots }, (_, i) => {
            const log = e.logs[i]
            return (
              <button
                key={log?.id ?? `empty-${i}`}
                onClick={() => openSlot(i)}
                className={`tabular inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold ${
                  log ? 'bg-accent-soft text-ink' : 'border border-dashed border-line text-muted'
                }`}
              >
                {log ? describeSet(log, e.metric, settings) : `Set ${i + 1}`}
                {log?.pr && <MedalIcon width={16} height={16} className="text-accent" aria-label="Personal record" />}
              </button>
            )
          })}
          <button onClick={() => openSlot(slots)} aria-label="Add a set" className="grid min-h-10 w-10 place-items-center rounded-xl bg-surface-2 text-muted">
            <PlusIcon width={18} height={18} />
          </button>
        </div>
      )}

      {best && (
        <div className="mt-2 flex items-start justify-between gap-2 text-xs text-muted">
          <span>
            Best est. 1RM today:{' '}
            <span className="font-semibold text-ink">
              {fmt(weightOut(best.value, settings), 1)} {weightLabel(settings)}
            </span>
          </span>
          <ShowHow lines={e1rmHow(best.set.weight!, best.set.reps!, settings)} />
        </div>
      )}

      <Sheet open={slot !== null} onClose={() => setSlot(null)} title={slot !== null ? `${e.name} · set ${slot + 1}` : ''}>
        {slot !== null && (
          <div className="space-y-4 pb-2">
            <p className="text-sm text-muted">
              Target: {e.reps}
              {e.legLift ? ' · leave ~2 reps in the tank' : ''}
            </p>
            <SetInputs metric={e.metric} values={values} onChange={setValues} settings={settings} />
            <div className="flex gap-2">
              {e.logs[slot] && (
                <Button variant="danger" className="flex-1" onClick={remove}>
                  Delete
                </Button>
              )}
              <Button className="flex-[2]" onClick={save}>
                {e.logs[slot] ? 'Save changes' : live ? 'Log set + start rest' : 'Log set'}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
