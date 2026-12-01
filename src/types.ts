// All stored numbers use canonical units: lbs, inches, seconds, minutes.
// Display units (kg, cm) are converted only at the edges (see lib/units.ts).

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Sunday, like Date#getDay
export type DayKind = 'gym' | 'court' | 'rest'

/** What a block logs per set. */
export type Metric =
  | 'check' // just tick it off
  | 'weightReps' // weight × reps
  | 'reps'
  | 'time' // seconds, lower is better
  | 'height' // inches, higher is better
  | 'count' // e.g. suicides

export type LiftKey = 'trapBar' | 'bench' | 'backSquat' | 'frontSquat'

export interface PlanBlock {
  id: string
  name: string
  detail: string
  minutes: number
  metric: Metric
  liftKey?: LiftKey
}

export interface PlanDay {
  weekday: Weekday
  title: string
  kind: DayKind
  blocks: PlanBlock[]
}

export interface LoggedSet {
  id: string
  weight?: number // lbs
  reps?: number
  seconds?: number
  inches?: number
  count?: number
  pr?: boolean
  note?: string
  at: number
}

export interface SessionBlock {
  blockId: string
  name: string
  detail: string
  plannedMinutes: number
  metric: Metric
  liftKey?: LiftKey
  done: boolean
  sets: LoggedSet[]
  note?: string
}

export interface Session {
  id?: number
  date: string // YYYY-MM-DD
  weekday: Weekday
  title: string
  kind: DayKind
  plannedMinutes: number
  blocks: SessionBlock[]
  /** Running timer: when it was last started (ms), or null when paused. */
  timerStartedAt: number | null
  /** Time banked before the current run. */
  elapsedMs: number
  /** Minutes trained (filled from the timer, editable). */
  minutes: number
  completed: boolean
  note?: string
  updatedAt: number
}

export interface Zone {
  makes: number
  attempts: number
}

export interface HoopsSession {
  id?: number
  date: string
  minutes: number
  rim: Zone
  mid: Zone
  three: Zone
  suicides: number
  note?: string
  updatedAt: number
}

export type TestKey = 'runningVert' | 'standingVert' | 'sprint34' | 'laneAgility' | 'reactiveShuttle' | 'bench185' | 'bodyFat' | 'bodyWeight'

export interface TestEntry {
  id?: number
  date: string
  key: TestKey
  value: number // canonical unit
  pr?: boolean
  note?: string
}

export type Appearance = 'auto' | 'light' | 'dark'
export type Palette = 'hardwood' | 'forest' | 'navy' | 'burgundy'

export interface Settings {
  id: 'settings'
  weightUnit: 'lbs' | 'kg'
  lengthUnit: 'in' | 'cm'
  appearance: Appearance
  palette: Palette
  restSeconds: number
  targets: Record<TestKey, number | null>
  /** Jump program anchor: program week (1–12) during the week starting on anchorMonday. */
  jumpWeek: number
  jumpAnchorMonday: string
  lastBackupAt: number | null
  backupNudgeDismissedAt: number | null
}
