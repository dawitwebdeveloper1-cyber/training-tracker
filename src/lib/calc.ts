import type { HoopsSession, LoggedSet, Metric, PlanDay, Session, SessionBlock, Settings, TestEntry } from '../types'
import type { TestDef } from '../seed'
import { addDays, daysBetween, mondayOf, weekdayOf } from './date'
import { fmt, lengthLabel, lengthOut, round, weightLabel, weightOut } from './units'

// ---------- Estimated 1-rep max (Epley) ----------

export function e1rm(weight: number, reps: number): number {
  return reps <= 1 ? weight : weight * (1 + reps / 30)
}

export function e1rmHow(weightLbs: number, reps: number, s: Settings): string[] {
  const w = fmt(weightOut(weightLbs, s))
  const u = weightLabel(s)
  if (reps <= 1) return ['Epley formula: 1RM = weight × (1 + reps ÷ 30)', `A single rep is already a 1-rep max: ${w} ${u}`]
  const factor = 1 + reps / 30
  return [
    'Epley formula: 1RM = weight × (1 + reps ÷ 30)',
    `= ${w} × (1 + ${reps} ÷ 30)`,
    `= ${w} × ${round(factor, 3)}`,
    `= ${fmt(weightOut(e1rm(weightLbs, reps), s))} ${u}`,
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

// ---------- Shooting ----------

export function shooting(list: HoopsSession[]) {
  const zones = (['rim', 'mid', 'three'] as const).map((z) => ({
    zone: z,
    makes: list.reduce((a, h) => a + h[z].makes, 0),
    attempts: list.reduce((a, h) => a + h[z].attempts, 0),
  }))
  const makes = zones.reduce((a, z) => a + z.makes, 0)
  const attempts = zones.reduce((a, z) => a + z.attempts, 0)
  const pct = attempts ? (makes / attempts) * 100 : null
  const names = { rim: 'Rim', mid: 'Mid-range', three: 'Three' }
  const lines = [
    ...zones.map((z) => `${names[z.zone]}: ${z.makes} made of ${z.attempts}`),
    `Total made = ${zones.map((z) => z.makes).join(' + ')} = ${makes}`,
    `Total attempts = ${zones.map((z) => z.attempts).join(' + ')} = ${attempts}`,
    attempts ? `Shooting % = ${makes} ÷ ${attempts} × 100 = ${fmt(pct!)}%` : 'No attempts yet, so no percentage.',
  ]
  return { zones, makes, attempts, pct, lines }
}

export const zonePct = (makes: number, attempts: number) => (attempts ? `${Math.round((makes / attempts) * 100)}%` : '–')

// ---------- Weekly summary ----------

export function planMinutes(day: PlanDay | undefined): number {
  return day ? day.blocks.reduce((a, b) => a + b.minutes, 0) : 0
}

export function weekSummary(weekMonday: string, plan: PlanDay[], sessions: Session[], hoops: HoopsSession[]) {
  const weekEnd = addDays(weekMonday, 6)
  const inWeek = (d: string) => d >= weekMonday && d <= weekEnd
  const ws = sessions.filter((x) => inWeek(x.date))
  const wh = hoops.filter((x) => inWeek(x.date))
  const trainingDays = plan.filter((d) => d.kind !== 'rest')
  const plannedMinutes = plan.reduce((a, d) => a + planMinutes(d), 0)
  const sessionMinutes = ws.reduce((a, x) => a + x.minutes, 0)
  const hoopsMinutes = wh.reduce((a, x) => a + x.minutes, 0)
  const trainedMinutes = sessionMinutes + hoopsMinutes
  const completedSessions = ws.filter((x) => x.completed).length
  const lines = [
    `Training sessions this week: ${ws.map((x) => x.minutes).join(' + ') || '0'} = ${sessionMinutes} min`,
    `Hoops sessions this week: ${wh.map((x) => x.minutes).join(' + ') || '0'} = ${hoopsMinutes} min`,
    `Trained = ${sessionMinutes} + ${hoopsMinutes} = ${trainedMinutes} min`,
    `Planned = ${trainingDays.map((d) => planMinutes(d)).join(' + ')} = ${plannedMinutes} min (sum of every block in the plan)`,
    plannedMinutes ? `Progress = ${trainedMinutes} ÷ ${plannedMinutes} = ${Math.round((trainedMinutes / plannedMinutes) * 100)}%` : 'No planned minutes.',
  ]
  return { plannedMinutes, trainedMinutes, plannedSessions: trainingDays.length, completedSessions, lines }
}

/** Minutes per week (sessions + hoops), oldest first. */
export function weeklyMinutesSeries(sessions: Session[], hoops: HoopsSession[]) {
  const map = new Map<string, number>()
  for (const x of [...sessions, ...hoops]) {
    const wk = mondayOf(x.date)
    map.set(wk, (map.get(wk) ?? 0) + x.minutes)
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }))
}

// ---------- Streak ----------

/** Planned training days completed in a row, ending today (today does not break it until it's over). */
export function streak(plan: PlanDay[], sessions: Session[], today: string): number {
  const trainingDays = new Set(plan.filter((d) => d.kind !== 'rest').map((d) => d.weekday))
  if (!trainingDays.size) return 0
  const done = new Set(sessions.filter((x) => x.completed).map((x) => x.date))
  let count = 0
  for (let i = 0; i < 730; i++) {
    const day = addDays(today, -i)
    if (!trainingDays.has(weekdayOf(day))) continue
    if (done.has(day)) count++
    else if (i > 0) break
  }
  return count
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
    case '%':
      return '%'
  }
}

/** Canonical → display number. */
export function testOut(def: TestDef, v: number, s: Settings): number {
  if (def.unit === 'length') return round(lengthOut(v, s), 1)
  if (def.unit === 'weight') return round(weightOut(v, s), 1)
  if (def.unit === 'sec') return round(v, 2)
  return round(v, 1)
}

export function testFormat(def: TestDef, v: number, s: Settings): string {
  const u = testUnitLabel(def, s)
  return `${testOut(def, v, s)}${u === '%' ? '%' : ` ${u}`}`
}

/** 0–1 how close a value is to target, direction-aware. */
export function testProgress(def: TestDef, value: number, target: number): number {
  if (value <= 0 || target <= 0) return 0
  return Math.min(1, def.higherIsBetter ? value / target : target / value)
}

export function isBetter(def: TestDef, a: number, b: number): boolean {
  return def.higherIsBetter ? a > b : a < b
}

/** Entries for one test, oldest first. */
export function testHistory(tests: TestEntry[], key: TestEntry['key']): TestEntry[] {
  return tests.filter((t) => t.key === key).sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0))
}

export function lastTestDate(tests: TestEntry[]): string | null {
  return tests.reduce<string | null>((a, t) => (!a || t.date > a ? t.date : a), null)
}

export function testDue(tests: TestEntry[], today: string): { due: boolean; days: number | null } {
  const last = lastTestDate(tests)
  if (!last) return { due: true, days: null }
  const days = daysBetween(last, today)
  return { due: days >= 28, days }
}

// ---------- Jump program ----------

export const JUMP_PHASES = ['Base', 'Force', 'Game-like'] as const

export function jumpProgram(s: Settings, today: string) {
  const weeksSince = Math.floor(daysBetween(s.jumpAnchorMonday, mondayOf(today)) / 7)
  const week = ((((s.jumpWeek - 1 + weeksSince) % 12) + 12) % 12) + 1
  const phase = Math.floor((week - 1) / 4)
  return { week, phase, phaseName: JUMP_PHASES[phase], weekInPhase: ((week - 1) % 4) + 1 }
}

// ---------- Sets ----------

export function describeSet(set: LoggedSet, metric: Metric, s: Settings): string {
  switch (metric) {
    case 'weightReps':
      return set.weight ? `${fmt(weightOut(set.weight, s))} ${weightLabel(s)} × ${set.reps ?? 0}` : `${set.reps ?? 0} reps`
    case 'reps':
      return `${set.reps ?? 0} reps`
    case 'time':
      return `${fmt(set.seconds ?? 0, 2)} s`
    case 'height':
      return `${fmt(lengthOut(set.inches ?? 0, s))} ${lengthLabel(s)}`
    case 'count':
      return `${set.count ?? 0}`
    case 'check':
      return 'Done'
  }
}

/** Score a set so "better" can be compared across sessions. Higher score = better. */
function setScore(set: LoggedSet, metric: Metric): number | null {
  switch (metric) {
    case 'weightReps':
      return set.weight && set.reps ? e1rm(set.weight, set.reps) : (set.reps ?? null)
    case 'reps':
      return set.reps ?? null
    case 'time':
      return set.seconds ? -set.seconds : null
    case 'height':
      return set.inches ?? null
    case 'count':
      return set.count ?? null
    case 'check':
      return null
  }
}

/** Is this set a new best for the block (same lift, or same block name), against all other sessions' sets? */
export function isSetPR(set: LoggedSet, block: SessionBlock, otherSessions: Session[], sameSessionSets: LoggedSet[]): boolean {
  const score = setScore(set, block.metric)
  if (score === null) return false
  const matches = (b: SessionBlock) =>
    b.metric === block.metric && (block.liftKey ? b.liftKey === block.liftKey : b.name.toLowerCase() === block.name.toLowerCase())
  const previous = [...otherSessions.flatMap((x) => x.blocks.filter(matches).flatMap((b) => b.sets)), ...sameSessionSets.filter((x) => x.id !== set.id)]
  const scores = previous.map((p) => setScore(p, block.metric)).filter((x): x is number => x !== null)
  // A first-ever set isn't a "record" yet; it's the baseline.
  return scores.length > 0 && score > Math.max(...scores)
}

/** Last set logged for the same block in an earlier session (for quick-add). */
export function lastSetFor(block: SessionBlock, sessions: Session[], beforeDate: string): LoggedSet[] | null {
  const prior = sessions.filter((x) => x.date < beforeDate).sort((a, b) => b.date.localeCompare(a.date))
  for (const x of prior) {
    const match = x.blocks.find((b) => b.blockId === block.blockId || (b.name === block.name && b.metric === block.metric))
    if (match?.sets.length) return match.sets
  }
  return null
}
