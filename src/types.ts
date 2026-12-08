// All stored numbers use canonical units: lbs, inches, seconds, minutes.
// Display units (kg, cm) are converted only at the edges (see lib/units.ts).

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Sunday, like Date#getDay

/** What an exercise logs per set. */
export type Metric =
  | 'check' // just tick it off (warm-up, drills, basketball)
  | 'weightReps' // weight × reps
  | 'reps'
  | 'time' // seconds, lower is better (sprints, suicides)
  | 'hold' // seconds, higher is better (plank)
  | 'height' // inches, higher is better (reach / touch)
  | 'distance' // inches, higher is better (broad jump)

export type LiftKey = 'bench' | 'latPulldown' | 'backSquat' | 'trapBar' | 'rdl'

/**
 * Which part of the week an exercise belongs to. When a day is missed, each part moves as one piece.
 * Priority when rebuilding: jumpsLegs, fullUpper, speed, lightUpper; core keeps about 3 a week.
 */
export type Module = 'warmup' | 'speed' | 'jumpsLegs' | 'fullUpper' | 'lightUpper' | 'core' | 'court' | 'conditioning'

/** How the 12-week jump program changes an exercise. */
export type JumpTag = 'depth' | 'approach' | 'plyo' | 'contrast' | 'sprint'

/** Accessory family, for the every-4-weeks swap suggestions. Main lifts have none. */
export type SwapGroup =
  | 'inclinePress'
  | 'shoulderPress'
  | 'row'
  | 'lateralRaise'
  | 'rearDelt'
  | 'biceps'
  | 'triceps'
  | 'chestLight'
  | 'wrist'
  | 'calves'
  | 'hamstring'
  | 'lunge'
  | 'abs'

export interface PlanExercise {
  id: string
  name: string
  sets: number
  /** Free text shown after the sets: "6", "8 / leg", "45 s", "3 max". */
  reps: string
  metric: Metric
  /** Rest after each set, seconds. */
  restSec: number
  module: Module
  /** Fixed-length block (warm-up, drills, basketball): counts this many minutes instead of sets. */
  minutes?: number
  perSide?: boolean
  liftKey?: LiftKey
  /** Leg lift: shows "Leave ~2 reps in the tank." */
  legLift?: boolean
  tag?: JumpTag
  swap?: SwapGroup
  note?: string
  /** Added by the jump program for this week (never stored in the plan). */
  phaseNote?: string
  /** Set when the week was rebuilt and this moved here from another day. */
  movedFrom?: Weekday
}

export interface PlanDay {
  weekday: Weekday
  title: string
  exercises: PlanExercise[]
  /** In an adjusted week: you said you can't go this day. */
  off?: boolean
}

export interface DroppedItem {
  name: string
  from: Weekday
  minutes: number
  reason: string
}

/** One week's adjusted plan. No record for a week = the normal plan. */
export interface WeekPlan {
  monday: string // YYYY-MM-DD, key
  days: PlanDay[] // Monday → Sunday
  dropped: DroppedItem[]
  updatedAt: number
}

export interface LoggedSet {
  id: string
  weight?: number // lbs
  reps?: number
  seconds?: number
  inches?: number
  pr?: boolean
  at: number
}

/** An exercise as done in one session: a copy of the plan (after the jump program) plus what was logged. */
export interface SessionExercise extends Omit<PlanExercise, 'id'> {
  exId: string
  done: boolean
  logs: LoggedSet[]
}

export interface Session {
  id?: number
  date: string // YYYY-MM-DD
  weekday: Weekday
  title: string
  exercises: SessionExercise[]
  /** Minutes trained (estimate or what you entered at the end). */
  minutes: number
  completed: boolean
  note?: string
  updatedAt: number
}

export type TestKey =
  | 'standingVert'
  | 'approachTouch'
  | 'sprint34'
  | 'laneAgility'
  | 'shuttle5105'
  | 'broadJump'
  | 'maxPushups'
  | 'maxPullups'
  | 'benchE1rm'
  | 'squatE1rm'
  | 'trapBarE1rm'
  | 'bodyWeight'

export interface TestEntry {
  id?: number
  date: string
  key: TestKey
  /** Best of the tries, canonical unit. */
  value: number
  tries: number[]
  /** e1RM tests: the set it came from. */
  weight?: number
  reps?: number
  pr?: boolean
  note?: string
}

export type DailyKind = 'pushups' | 'pullups' | 'halfPullups' | 'negatives' | 'situps'

export interface DailySet {
  id: string
  kind: DailyKind
  reps: number
  at: number
}

export interface DailyLog {
  date: string // key
  sets: DailySet[]
}

export interface SwapSuggestion {
  from: string
  to: string
  status: 'pending' | 'approved' | 'skipped'
}

export interface SwapRound {
  phaseStart: string
  items: SwapSuggestion[]
}

export type Appearance = 'auto' | 'light' | 'dark'
export type Palette = 'hardwood' | 'forest' | 'navy' | 'burgundy'
export type CourtStatus = 'yes' | 'maybe' | 'no'

export interface Settings {
  id: 'settings'
  appName: string
  weightUnit: 'lbs' | 'kg'
  lengthUnit: 'in' | 'cm'
  appearance: Appearance
  palette: Palette
  /** Your goal per test (null = just track it). */
  targets: Record<TestKey, number | null>
  /** Standing reach in inches, to turn an approach touch into a vertical. */
  standingReach: number | null
  /** Jump program: program week (1–12) during the week starting on programAnchorMonday. */
  programWeek: number
  programAnchorMonday: string
  /** Monday you started using the app; no swap suggestions during the first phase. */
  startMonday: string
  /** This phase's accessory swap suggestions (made once per phase, from the second phase on). */
  swaps: SwapRound | null
  /** Index 0 = Sunday … 6 = Saturday. */
  courtDays: CourtStatus[]
  gymDays: boolean[]
  schoolDays: boolean[]
  schoolDayMaxMin: number
  weekendMaxMin: number
  dailyGoals: { pushups: number; pullups: number; situps: number }
  lastBackupAt: number | null
  backupNudgeDismissedAt: number | null
}
