import type { DailyKind, DailyLog, LoggedSet, Metric, PlanExercise, Session, SessionExercise, Settings, TestEntry, Weekday } from '../types'
import type { TestDef } from '../seed'
import { addDays, daysBetween, mondayOf } from './date'
import { fmt, lengthLabel, lengthOut, round, weightLabel, weightOut } from './units'

// ---------- Estimated 1-rep max (Epley) ----------

/** Epley: weight × (1 + reps ÷ 30). One rep is already a 1-rep max. */
export function e1rm(weight: number, reps: number): number {
  return reps <= 1 ? weight : weight * (1 + reps / 30)
}

export function e1rmHow(weightLbs: number, reps: number, s: Settings): string[] {
  const w = fmt(weightOut(weightLbs, s), 2)
  const u = weightLabel(s)
  if (reps <= 1) return ['Epley: 1RM = weight × (1 + reps ÷ 30)', `A single rep is already a 1-rep max: ${w} ${u}`]
  return [
    'Epley: 1RM = weight × (1 + reps ÷ 30)',
    `= ${w} × (1 + ${reps} ÷ 30)`,
    `= ${w} × ${fmt(1 + reps / 30, 4)}`,
    `= ${fmt(weightOut(e1rm(weightLbs, reps), s), 1)} ${u}`,
  ]
}

/** Best e1RM set in a list, or null. */
export function bestE1rmSet(sets: LoggedSet[]): { set: LoggedSet; value: number } | null {
  let best: { set: LoggedSet; value: number } | null = null
  for (const set of sets) {
    if (!set.weight || !set.reps) continue
    const value = e1rm(set.weight, set.reps)
    if (!best || value > best.value) best = { set, value }
  }
  return best
}

// ---------- Time estimates ----------

/** Setting up an exercise (loading the bar, finding a bench). */
export const SETUP_SEC = 60
const WORK_SEC = { sprint: 15, jump: 20, contrast: 75, set: 45 }

type Timed = Pick<PlanExercise, 'name' | 'sets' | 'reps' | 'metric' | 'restSec' | 'minutes' | 'perSide' | 'tag'>

/** Seconds of work in one set (both legs for per-leg work). */
export function workSeconds(e: Timed): number {
  let one = WORK_SEC.set
  if (e.metric === 'hold') one = parseInt(e.reps, 10) || WORK_SEC.set
  else if (e.tag === 'sprint') one = WORK_SEC.sprint
  else if (e.tag === 'contrast') one = WORK_SEC.contrast
  else if (e.tag) one = WORK_SEC.jump
  return e.perSide ? one * 2 : one
}

/** Seconds an exercise takes: setup + sets × work + rests between sets. Fixed blocks count their minutes. */
export function exerciseSeconds(e: Timed): number {
  if (e.minutes != null) return e.minutes * 60
  if (e.sets <= 0) return 0
  return SETUP_SEC + e.sets * workSeconds(e) + (e.sets - 1) * e.restSec
}

export function exerciseHow(e: Timed): string {
  if (e.minutes != null) return `${e.name}: ${e.minutes} min (fixed) = ${e.minutes * 60} s`
  if (e.sets <= 0) return `${e.name}: 0 sets = 0 s`
  const w = workSeconds(e)
  return `${e.name}: ${SETUP_SEC} s setup + ${e.sets} × ${w} s work + ${e.sets - 1} × ${e.restSec} s rest = ${exerciseSeconds(e)} s`
}

export function totalSeconds(list: Timed[]): number {
  return list.reduce((a, e) => a + exerciseSeconds(e), 0)
}

/** Whole minutes for a list of exercises (rounded to the nearest minute). */
export function totalMinutes(list: Timed[]): number {
  return Math.round(totalSeconds(list) / 60)
}

export function minutesHow(list: Timed[]): string[] {
  const secs = totalSeconds(list)
  return [
    `Each exercise = ${SETUP_SEC} s setup + sets × work + (sets − 1) × rest.`,
    `Work per set: sprint ${WORK_SEC.sprint} s, jumps ${WORK_SEC.jump} s, squat + box jumps ${WORK_SEC.contrast} s, holds their time, other sets ${WORK_SEC.set} s (doubled for per-leg work).`,
    ...list.map(exerciseHow),
    `Total = ${list.map((e) => exerciseSeconds(e)).join(' + ') || '0'} = ${secs} s`,
    `= ${secs} ÷ 60 = ${fmt(secs / 60, 2)} → ${Math.round(secs / 60)} min`,
  ]
}

export const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`)

export const isSchoolDay = (wd: Weekday, s: Settings) => s.schoolDays[wd]
export const dayLimit = (wd: Weekday, s: Settings) => (s.schoolDays[wd] ? s.schoolDayMaxMin : s.weekendMaxMin)

// ---------- 12-week jump program ----------

export const PHASES = ['Base', 'Force', 'Game-like'] as const

export interface ProgramWeek {
  week: number // 1–12
  phase: number // 0–2
  phaseName: (typeof PHASES)[number]
  weekInPhase: number // 1–4
  deload: boolean
  /** Monday of week 1 of this phase. */
  phaseStart: string
}

export function programWeek(s: Pick<Settings, 'programWeek' | 'programAnchorMonday'>, date: string): ProgramWeek {
  const monday = mondayOf(date)
  const weeksSince = Math.floor(daysBetween(s.programAnchorMonday, monday) / 7)
  const week = ((((s.programWeek - 1 + weeksSince) % 12) + 12) % 12) + 1
  const phase = Math.floor((week - 1) / 4)
  const weekInPhase = ((week - 1) % 4) + 1
  return { week, phase, phaseName: PHASES[phase], weekInPhase, deload: weekInPhase === 4, phaseStart: addDays(monday, -(weekInPhase - 1) * 7) }
}

const JUMPY = new Set(['depth', 'approach', 'plyo'])

/** The exercise as it should be done this program week. Fixed-length blocks never change. */
export function applyProgram<T extends PlanExercise | SessionExercise>(e: T, p: ProgramWeek): T {
  if (e.minutes != null || e.sets <= 0) return e
  const out = { ...e }
  const notes: string[] = []
  if (p.phase === 0) {
    if (e.tag === 'depth') {
      out.name = e.name.replace(/depth jumps?/i, 'Depth drops')
      notes.push('Base phase: step off and stick the landing. No jump.')
    }
    if (e.tag && JUMPY.has(e.tag) && e.sets > 2) {
      out.sets = e.sets - 1
      notes.push(`Base phase: lighter jump volume (${e.sets} → ${out.sets} sets).`)
    }
  } else if (p.phase === 1) {
    if (e.tag === 'contrast') notes.push('Force phase: go heavier on the squat, then jump hard.')
  } else {
    if (e.tag === 'approach') {
      out.sets = e.sets + 1
      notes.push(`Game-like phase: more approach jumps (${e.sets} → ${out.sets} sets).`)
    }
    if (e.tag) notes.push('Game-like phase: fast, sport-style reps.')
  }
  if (p.deload) {
    const before = out.sets
    out.sets = Math.ceil(before / 2)
    notes.push(`Deload week: about half the sets (${before} → ${out.sets}), go lighter.`)
  }
  if (notes.length) out.phaseNote = notes.join(' ')
  return out
}

/** Retest at the end of every phase, right before the deload: from Friday of week 3 until a test is logged. */
export function retestDue(s: Settings, today: string, tests: TestEntry[]): boolean {
  if (!tests.length) return false // the "Baseline not tested yet" note covers this
  const p = programWeek(s, today)
  const windowStart = addDays(p.phaseStart, 2 * 7 + 4) // Friday of week 3
  if (today < windowStart) return false
  return !tests.some((t) => t.date >= windowStart)
}

// ---------- Tests ----------

export function testUnitLabel(def: TestDef, s: Settings): string {
  switch (def.unit) {
    case 'length':
      return lengthLabel(s)
    case 'weight':
      return weightLabel(s)
    case 'sec':
      return 's'
    case 'reps':
      return 'reps'
  }
}

/** Canonical → display number (2 decimals, so hundredths always show). */
export function testOut(def: TestDef, v: number, s: Settings): number {
  if (def.unit === 'length') return round(lengthOut(v, s), 2)
  if (def.unit === 'weight') return round(weightOut(v, s), 2)
  return round(v, 2)
}

export function testFormat(def: TestDef, v: number, s: Settings): string {
  const n = testOut(def, v, s)
  return `${def.unit === 'sec' ? n.toFixed(2) : fmt(n, 2)} ${testUnitLabel(def, s)}`
}

export function isBetter(def: Pick<TestDef, 'higherIsBetter'>, a: number, b: number): boolean {
  return def.higherIsBetter ? a > b : a < b
}

export function bestOf(def: Pick<TestDef, 'higherIsBetter'>, values: number[]): number | undefined {
  return values.reduce<number | undefined>((best, v) => (best === undefined || isBetter(def, v, best) ? v : best), undefined)
}

/** How far the best is from the target, in display units, exact to 0.01 (worked in whole hundredths). */
export function toGo(def: TestDef, best: number, target: number, s: Settings): { left: number; reached: boolean; lines: string[] } {
  const b = Math.round(testOut(def, best, s) * 100)
  const t = Math.round(testOut(def, target, s) * 100)
  const diff = def.higherIsBetter ? t - b : b - t
  const u = testUnitLabel(def, s)
  const left = Math.max(0, diff) / 100
  const lines = def.higherIsBetter
    ? [`Higher is better.`, `Left = target − best = ${(t / 100).toFixed(2)} − ${(b / 100).toFixed(2)} = ${(diff / 100).toFixed(2)} ${u}`]
    : [`Lower is better.`, `Left = best − target = ${(b / 100).toFixed(2)} − ${(t / 100).toFixed(2)} = ${(diff / 100).toFixed(2)} ${u}`]
  if (diff <= 0) lines.push(`Target reached${diff < 0 ? `, beaten by ${(-diff / 100).toFixed(2)} ${u}` : ''}.`)
  return { left, reached: diff <= 0, lines }
}

/** Entries for one test, oldest first. */
export function testHistory(tests: TestEntry[], key: TestEntry['key']): TestEntry[] {
  return tests.filter((t) => t.key === key).sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0))
}

export const feetInches = (inches: number) => {
  const ft = Math.floor(inches / 12)
  return `${ft} ft ${fmt(inches - ft * 12, 1)} in`
}

// ---------- Sets ----------

export function describeSet(set: LoggedSet, metric: Metric, s: Settings): string {
  switch (metric) {
    case 'weightReps':
      return set.weight ? `${fmt(weightOut(set.weight, s), 1)} ${weightLabel(s)} × ${set.reps ?? 0}` : `${set.reps ?? 0} reps`
    case 'reps':
      return `${set.reps ?? 0} reps`
    case 'time':
      return `${(set.seconds ?? 0).toFixed(2)} s`
    case 'hold':
      return `${fmt(set.seconds ?? 0, 1)} s`
    case 'height':
    case 'distance':
      return `${fmt(lengthOut(set.inches ?? 0, s), 2)} ${lengthLabel(s)}`
    case 'check':
      return 'Done'
  }
}

/** Higher score = better, so "better" compares across metrics. */
function setScore(set: LoggedSet, metric: Metric): number | null {
  switch (metric) {
    case 'weightReps':
      return set.weight && set.reps ? e1rm(set.weight, set.reps) : (set.reps ?? null)
    case 'reps':
      return set.reps ?? null
    case 'time':
      return set.seconds ? -set.seconds : null
    case 'hold':
      return set.seconds ?? null
    case 'height':
    case 'distance':
      return set.inches ?? null
    case 'check':
      return null
  }
}

const sameExercise = (a: Pick<SessionExercise, 'name' | 'metric' | 'liftKey'>, b: Pick<SessionExercise, 'name' | 'metric' | 'liftKey'>) =>
  a.metric === b.metric && (a.liftKey ? a.liftKey === b.liftKey : a.name.toLowerCase() === b.name.toLowerCase())

/** Is this set a new best for the exercise, against every other set ever logged for it? A first-ever set is the baseline, not a record. */
export function isSetPR(set: LoggedSet, e: SessionExercise, allSets: LoggedSet[]): boolean {
  const score = setScore(set, e.metric)
  if (score === null) return false
  const scores = allSets
    .filter((x) => x.id !== set.id)
    .map((p) => setScore(p, e.metric))
    .filter((x): x is number => x !== null)
  return scores.length > 0 && score > Math.max(...scores)
}

/** Every set ever logged for the same exercise (all sessions). */
export function setsFor(e: SessionExercise, sessions: Session[]): LoggedSet[] {
  return sessions.flatMap((x) => x.exercises.filter((y) => sameExercise(y, e)).flatMap((y) => y.logs))
}

/** The sets logged for this exercise last time (an earlier session), to show what to beat. */
export function lastTimeFor(e: SessionExercise, sessions: Session[], beforeDate: string): { date: string; logs: LoggedSet[] } | null {
  const prior = sessions.filter((x) => x.date < beforeDate).sort((a, b) => b.date.localeCompare(a.date))
  for (const x of prior) {
    const match = x.exercises.find((y) => sameExercise(y, e) && y.logs.length)
    if (match) return { date: x.date, logs: match.logs }
  }
  return null
}

/** Best result of a session's sets for one exercise name (for sprint / jump charts). */
export function bestLogged(e: SessionExercise): number | null {
  const scores = e.logs.map((l) => setScore(l, e.metric)).filter((x): x is number => x !== null)
  if (!scores.length) return null
  const best = Math.max(...scores)
  return e.metric === 'time' ? -best : best
}

// ---------- Daily ----------

export function dailyTotals(log: DailyLog | undefined): Record<DailyKind, number> {
  const t: Record<DailyKind, number> = { pushups: 0, pullups: 0, halfPullups: 0, negatives: 0, situps: 0 }
  for (const x of log?.sets ?? []) t[x.kind] += x.reps
  return t
}

/** Days in a row with daily reps logged, ending today (today doesn't break it until it's over). */
export function dailyStreak(logs: DailyLog[], today: string): number {
  const days = new Set(logs.filter((l) => l.sets.length).map((l) => l.date))
  let count = 0
  for (let i = 0; i < 3650; i++) {
    const d = addDays(today, -i)
    if (days.has(d)) count++
    else if (i > 0) break
  }
  return count
}
