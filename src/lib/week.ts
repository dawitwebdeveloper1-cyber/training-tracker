import { db } from '../db'
import type { DroppedItem, Module, PlanDay, PlanExercise, Settings, WeekPlan, Weekday } from '../types'
import { applyProgram, dayLimit, programWeek, totalMinutes } from './calc'
import { addDays, mondayOf, toISO, todayISO, WEEK_ORDER, weekdayOf } from './date'
import { uid } from './uid'

/** Position in the week, Monday = 0 … Sunday = 6. */
export const dayIndex = (wd: Weekday) => (wd + 6) % 7

export const WEDNESDAY: Weekday = 3

interface ModuleInfo {
  label: string
  /** Lower moves first. */
  priority: number
  /** Only on court days (sprints on the court, basketball, suicides). */
  courtOnly: boolean
  /** Needs the gym. */
  gym: boolean
  /** Explosive work goes at the start of a session, while fresh. */
  explosive: boolean
}

export const MODULES: Record<Module, ModuleInfo> = {
  jumpsLegs: { label: 'Jumps + heavy legs', priority: 1, courtOnly: false, gym: true, explosive: true },
  fullUpper: { label: 'Full upper', priority: 2, courtOnly: false, gym: true, explosive: false },
  speed: { label: 'Sprints + approach jumps', priority: 3, courtOnly: true, gym: false, explosive: true },
  lightUpper: { label: 'Light upper', priority: 4, courtOnly: false, gym: true, explosive: false },
  core: { label: 'Core', priority: 5, courtOnly: false, gym: false, explosive: false },
  court: { label: 'Basketball', priority: 6, courtOnly: true, gym: false, explosive: false },
  conditioning: { label: 'Suicides', priority: 7, courtOnly: true, gym: false, explosive: false },
  warmup: { label: 'Warm-up', priority: 99, courtOnly: false, gym: false, explosive: true },
}

export const MODULE_ORDER: Module[] = ['warmup', 'speed', 'jumpsLegs', 'fullUpper', 'lightUpper', 'core', 'court', 'conditioning']

/** Parts that can be pushed off a day to make room for more important work. */
const BUMPABLE: Module[] = ['lightUpper', 'core']

/** Core should still happen about this many times a week. */
export const CORE_PER_WEEK = 3

export interface Move {
  label: string
  from: Weekday
  to: Weekday
  minutes: number
  /** Landed on a "maybe" court day. */
  maybe: boolean
}

export interface AdjustResult {
  days: PlanDay[]
  moves: Move[]
  dropped: DroppedItem[]
}

/** The normal plan as a Monday → Sunday list. */
export function baseWeek(plan: PlanDay[]): PlanDay[] {
  return WEEK_ORDER.map((wd) => structuredClone(plan.find((d) => d.weekday === wd) ?? { weekday: wd, title: 'Rest', exercises: [] }))
}

/** The week that counts: the adjusted one if you changed it, otherwise the normal plan. */
export function weekDays(monday: string, plan: PlanDay[], weeks: WeekPlan[]): PlanDay[] {
  return weeks.find((w) => w.monday === monday)?.days ?? baseWeek(plan)
}

export function dayFor(date: string, plan: PlanDay[], weeks: WeekPlan[]): PlanDay {
  return weekDays(mondayOf(date), plan, weeks)[dayIndex(weekdayOf(date))]
}

export const isRestDay = (d: PlanDay) => d.weekday === WEDNESDAY || d.exercises.length === 0
const has = (d: PlanDay | undefined, m: Module) => !!d && !d.off && d.exercises.some((e) => e.module === m)
const isHeavy = (d: PlanDay | undefined) => has(d, 'jumpsLegs')

/** Explosive work right after the warm-up; everything else at the end. */
function insertModule(list: PlanExercise[], add: PlanExercise[], m: Module): PlanExercise[] {
  if (!MODULES[m].explosive) return [...list, ...add]
  const rank = MODULE_ORDER.indexOf(m)
  const at = list.findIndex((e) => !MODULES[e.module].explosive || MODULE_ORDER.indexOf(e.module) > rank)
  return at === -1 ? [...list, ...add] : [...list.slice(0, at), ...add, ...list.slice(at)]
}

/**
 * Take the days you can't go out of the week and move their work onto the days you can.
 * Nothing is placed before `firstOpen` (Monday = 0): those days have already happened.
 */
export function adjustWeek(start: PlanDay[], cantGo: Weekday[], firstOpen: number, s: Settings, monday: string): AdjustResult {
  const days = structuredClone(start)
  // Time as it will really be done that week (the jump program changes set counts).
  const p = programWeek(s, monday)
  const minutesOf = (list: PlanExercise[]) => totalMinutes(list.map((e) => applyProgram(e, p)))
  // avoid: a part pushed off a day to make room never goes back to that day.
  const pool: { module: Module; exercises: PlanExercise[]; fromIndex: number; from: Weekday; avoid?: number; bumpedBy?: string }[] = []

  for (const wd of cantGo) {
    const i = dayIndex(wd)
    const day = days[i]
    // A day that already passed can still be marked missed: its work moves onto the days still to come.
    if (day.off || isRestDay(day)) continue
    for (const m of MODULE_ORDER) {
      if (m === 'warmup') continue // each day keeps its own warm-up
      const exercises = day.exercises.filter((e) => e.module === m)
      if (!exercises.length) continue
      const from = exercises[0].movedFrom ?? day.weekday
      pool.push({ module: m, exercises: exercises.map((e) => ({ ...e, movedFrom: e.movedFrom ?? day.weekday })), fromIndex: i, from })
    }
    days[i] = { ...day, off: true, exercises: [] }
  }

  const moves: Move[] = []
  const dropped: DroppedItem[] = []

  while (pool.length) {
    // Most important first; ties keep week order (sort is stable).
    pool.sort((a, b) => MODULES[a.module].priority - MODULES[b.module].priority)
    const item = pool.shift()!
    const { module: m, fromIndex, from } = item
    const info = MODULES[m]
    const minutes = minutesOf(item.exercises)
    const drop = (reason: string) =>
      dropped.push({
        name: info.label,
        from,
        minutes,
        reason: item.bumpedBy ? `Made room for ${item.bumpedBy}, and ${reason[0].toLowerCase()}${reason.slice(1)}` : reason,
      })

    if (m === 'core') {
      const coreDays = days.filter((d) => has(d, 'core')).length
      if (coreDays >= CORE_PER_WEEK) {
        drop(`Core still happens ${coreDays} times this week without it`)
        continue
      }
    }

    // Sprints need a warm-up first; bring one along if the new day has none.
    const needsWarmup = m === 'speed'
    const withWarmup = (d: PlanDay) =>
      needsWarmup && !has(d, 'warmup')
        ? [{ id: uid(), name: 'Warm-up', sets: 0, reps: '', metric: 'check' as const, restSec: 0, module: 'warmup' as const, minutes: 10, movedFrom: from }]
        : []

    const open = days.map((d, i) => ({ d, i })).filter(({ d, i }) => i >= firstOpen && !d.off && d.weekday !== WEDNESDAY && i !== item.avoid)
    const placeOk = open.filter(({ d }) => (!info.courtOnly || s.courtDays[d.weekday] !== 'no') && (!info.gym || s.gymDays[d.weekday]))
    const notTwice = placeOk.filter(({ d }) => !has(d, m))
    const legsOk = notTwice.filter(({ d, i }) => m !== 'jumpsLegs' || (!isHeavy(days[i - 1]) && !isHeavy(days[i + 1]) && !isHeavy(d)))
    const fitsWith = (d: PlanDay, list: PlanExercise[]) => minutesOf([...list, ...withWarmup(d), ...item.exercises]) <= dayLimit(d.weekday, s)
    const fits = legsOk.filter(({ d }) => fitsWith(d, d.exercises))

    const byPreference = (a: { d: PlanDay; i: number }, b: { d: PlanDay; i: number }) =>
      // Court work: a sure court day beats a "maybe".
      (info.courtOnly ? Number(s.courtDays[a.d.weekday] === 'maybe') - Number(s.courtDays[b.d.weekday] === 'maybe') : 0) ||
      Math.abs(a.i - fromIndex) - Math.abs(b.i - fromIndex) ||
      b.i - a.i
    let best = fits.sort(byPreference)[0]

    // No room anywhere: push less important parts (core, light upper) off a day to make room. They get placed again, or dropped.
    if (!best && !BUMPABLE.includes(m)) {
      const options = legsOk.flatMap(({ d, i }) => {
        const removable = BUMPABLE.filter((b) => MODULES[b].priority > info.priority && has(d, b)).sort((a, b) => MODULES[b].priority - MODULES[a].priority)
        let list = d.exercises
        const out: Module[] = []
        for (const b of removable) {
          if (fitsWith(d, list)) break
          list = list.filter((e) => e.module !== b)
          out.push(b)
        }
        return out.length && fitsWith(d, list) ? [{ d, i, list, out, freed: minutesOf(d.exercises) - minutesOf(list) }] : []
      })
      const pick = options.sort((a, b) => a.freed - b.freed || byPreference(a, b))[0]
      if (pick) {
        for (const b of pick.out) {
          const exercises = pick.d.exercises.filter((e) => e.module === b).map((e) => ({ ...e, movedFrom: e.movedFrom ?? pick.d.weekday }))
          pool.push({ module: b, exercises, fromIndex: pick.i, from: exercises[0].movedFrom!, avoid: pick.i, bumpedBy: info.label })
        }
        days[pick.i] = { ...pick.d, exercises: pick.list }
        best = { d: days[pick.i], i: pick.i }
      }
    }

    if (best) {
      const warm = withWarmup(best.d)
      const exercises = warm.length ? insertModule(best.d.exercises, warm, 'warmup') : best.d.exercises
      days[best.i] = { ...best.d, exercises: insertModule(exercises, item.exercises, m) }
      moves.push({ label: info.label, from, to: best.d.weekday, minutes, maybe: info.courtOnly && s.courtDays[best.d.weekday] === 'maybe' })
      continue
    }

    drop(
      !open.length
        ? 'No open days left this week'
        : !placeOk.length
          ? info.courtOnly
            ? 'Court work only goes on court days, and none are open'
            : 'No open gym day left'
          : !notTwice.length
            ? 'Every open day that could take it already has it'
            : !legsOk.length
              ? 'Would put heavy legs on back-to-back days'
              : 'No room: every open day would go over its time limit',
    )
  }

  return { days, moves, dropped }
}

// ---------- Saving ----------

/** First day of that week that can still change (Monday = 0). Today is closed once you've started training. */
export function firstOpenDay(monday: string, today = todayISO(), startedToday = false): number {
  if (today < monday) return 0
  if (today > addDays(monday, 6)) return 7
  return dayIndex(weekdayOf(today)) + (startedToday ? 1 : 0)
}

/** Has today's session been started (anything logged or ticked)? */
export async function startedToday(today = todayISO()): Promise<boolean> {
  const s = await db.sessions.where('date').equals(today).first()
  return !!s && s.exercises.some((e) => e.done || e.logs.length > 0)
}

export async function saveWeek(monday: string, result: AdjustResult, previous?: WeekPlan) {
  await db.weeks.put({ monday, days: result.days, dropped: [...(previous?.dropped ?? []), ...result.dropped], updatedAt: Date.now() })
}

/** Put a week back how it was before a change (for Undo). */
export function restoreWeek(monday: string, previous: WeekPlan | undefined) {
  return previous ? db.weeks.put(previous) : db.weeks.delete(monday)
}

/** "Can't go" on one day: rebuild the rest of the week. Returns the result and an undo. */
export async function cantGoDay(date: string, plan: PlanDay[], s: Settings): Promise<{ result: AdjustResult; undo: () => Promise<unknown> }> {
  const monday = mondayOf(date)
  const previous = await db.weeks.get(monday)
  const result = adjustWeek(previous?.days ?? baseWeek(plan), [weekdayOf(date)], firstOpenDay(monday, todayISO(), await startedToday()), s, monday)
  await saveWeek(monday, result, previous)
  return { result, undo: () => restoreWeek(monday, previous) }
}

/** Sunday from 5 am, Monday and Tuesday: nudge to pick this week's days, unless the week is already set. */
export function checkInWeek(now: Date, weeks: WeekPlan[]): string | null {
  const today = toISO(now)
  const wd = now.getDay()
  let monday: string
  if (wd === 0 && now.getHours() >= 5) monday = addDays(today, 1)
  else if (wd === 1 || wd === 2) monday = mondayOf(today)
  else return null
  return weeks.some((w) => w.monday === monday) ? null : monday
}
