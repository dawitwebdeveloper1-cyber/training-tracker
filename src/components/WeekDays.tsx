import { useState } from 'react'
import type { DroppedItem, Module, PlanDay, Settings } from '../types'
import { dayLimit, formatMinutes, totalMinutes } from '../lib/calc'
import { addDays, formatDate, WEEKDAY_NAMES } from '../lib/date'
import { isRestDay, MODULES } from '../lib/week'
import { CheckIcon, ChevronIcon } from './icons'

interface Props {
  monday: string
  days: PlanDay[] // Monday → Sunday
  settings: Settings
  today?: string
  completedDates?: Set<string>
  /** Days with training already logged: no Can't go. */
  startedDates?: Set<string>
  /** Shows a "Can't go" button on days that can still change. */
  onCantGo?: (date: string) => void
}

/** Monday → Sunday list of a week, showing what moved where. Tap a day to see its exercises. */
export function WeekDays({ monday, days, settings, today, completedDates, startedDates, onCantGo }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {days.map((d, i) => {
        const date = addDays(monday, i)
        const done = completedDates?.has(date)
        const rest = !d.off && isRestDay(d)
        const minutes = totalMinutes(d.exercises)
        const over = !d.off && minutes > dayLimit(d.weekday, settings)
        const canChange = onCantGo && today && date >= today && !d.off && !rest && !done && !startedDates?.has(date)
        // In session order, so the chips read like the day.
        const modules = [...new Set(d.exercises.map((e) => e.module))].filter((m) => m !== 'warmup')
        const isOpen = open === date
        return (
          <li key={date} className={date === today ? 'bg-accent-soft/40' : ''}>
            <button
              className="flex w-full items-start gap-3 px-4 py-3 text-left disabled:cursor-default"
              onClick={() => setOpen(isOpen ? null : date)}
              disabled={rest || d.off}
              aria-expanded={isOpen}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {WEEKDAY_NAMES[d.weekday]} <span className="text-sm font-normal text-muted">{formatDate(date, { month: 'short', day: 'numeric' })}</span>
                  </span>
                  <span className={`tabular shrink-0 text-sm ${over ? 'font-semibold text-bad' : 'text-muted'}`}>
                    {done ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-accent">
                        <CheckIcon width={16} height={16} /> Done
                      </span>
                    ) : d.off ? (
                      "Can't go"
                    ) : rest ? (
                      'Rest'
                    ) : (
                      `~${formatMinutes(minutes)}`
                    )}
                  </span>
                </div>
                <p className={`text-sm text-muted ${d.off ? 'line-through' : ''}`}>{rest ? 'Daily push-ups, pull-ups, sit-ups only' : d.title}</p>
                {!d.off && !rest && (
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {modules.map((m) => (
                      <ModuleChip key={m} module={m} day={d} />
                    ))}
                  </ul>
                )}
                {over && <p className="mt-1 text-xs font-semibold text-bad">Over your {dayLimit(d.weekday, settings)} min limit for this day.</p>}
              </div>
              {!rest && !d.off && <ChevronIcon className={`mt-1 shrink-0 text-muted transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />}
            </button>
            {isOpen && (
              <ul className="space-y-1 px-4 pb-3 text-sm">
                {d.exercises.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3">
                    <span>
                      {e.name}
                      {e.movedFrom !== undefined && <span className="text-xs font-semibold text-accent"> · from {WEEKDAY_NAMES[e.movedFrom].slice(0, 3)}</span>}
                    </span>
                    <span className="tabular shrink-0 text-muted">{e.minutes != null ? `${e.minutes} min` : `${e.sets} × ${e.reps}`}</span>
                  </li>
                ))}
              </ul>
            )}
            {canChange && (
              <div className="px-4 pb-3">
                <button onClick={() => onCantGo(date)} className="min-h-10 rounded-lg bg-surface-2 px-3 text-sm font-semibold">
                  Can't go
                </button>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function ModuleChip({ module: m, day }: { module: Module; day: PlanDay }) {
  const moved = day.exercises.find((e) => e.module === m && e.movedFrom !== undefined)
  return (
    <li className={`rounded-lg px-2 py-1 text-xs ${moved ? 'bg-accent-soft font-semibold text-accent' : 'bg-surface-2 text-ink'}`}>
      {MODULES[m].label}
      {moved && <span className="font-normal"> · from {WEEKDAY_NAMES[moved.movedFrom!].slice(0, 3)}</span>}
    </li>
  )
}

export function DroppedList({ dropped }: { dropped: DroppedItem[] }) {
  if (!dropped.length) return null
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="font-semibold">Dropped this week</div>
      <ul className="mt-1 space-y-1 text-sm">
        {dropped.map((d, i) => (
          <li key={i}>
            <span className="font-medium">{d.name}</span>{' '}
            <span className="text-muted">
              ({WEEKDAY_NAMES[d.from]}, ~{d.minutes} min): {d.reason}.
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
