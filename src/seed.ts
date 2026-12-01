import type { LiftKey, Metric, PlanBlock, PlanDay, Settings, TestKey } from './types'
import { mondayOf, todayISO } from './lib/date'
import { uid } from './lib/uid'

const b = (name: string, minutes: number, metric: Metric, detail = '', liftKey?: LiftKey): PlanBlock => ({
  id: uid(),
  name,
  detail,
  minutes,
  metric,
  ...(liftKey ? { liftKey } : {}),
})

const warmUp = () => b('Warm-up', 10, 'check')
const hoops = (minutes = 45) => b('Hoops', minutes, 'check', 'Log shooting on the Hoops tab')

export function defaultPlan(): PlanDay[] {
  return [
    {
      weekday: 1,
      title: 'Court: plyos, reaction, decel',
      kind: 'court',
      blocks: [
        warmUp(),
        b('Light plyos', 10, 'check', 'Pogo hops, low box jumps'),
        b('Reaction and lateral', 10, 'check', 'Mirror drill, closeout-and-slide'),
        b('Deceleration', 5, 'check', '10 m sprint, stop in 2 steps, 5 reps'),
        hoops(),
      ],
    },
    {
      weekday: 2,
      title: 'Full body A: speed and strength',
      kind: 'gym',
      blocks: [
        warmUp(),
        b('Speed', 12, 'time', '4 × 10 m starts, 4 × three-quarter court sprints'),
        b('Jumps', 10, 'height', 'From the jump program'),
        b('Trap bar deadlift', 12, 'weightReps', '4 × 4', 'trapBar'),
        b('Bulgarian split squat', 8, 'weightReps', '3 × 6 each leg'),
        b('Heavy bench', 10, 'weightReps', '4 × 5', 'bench'),
        b('Pull-ups', 6, 'reps', '3 × 8'),
        b('Calves and core', 7, 'check'),
      ],
    },
    { weekday: 3, title: 'Rest', kind: 'rest', blocks: [] },
    {
      weekday: 4,
      title: 'Full body B: decel, lateral, contrast',
      kind: 'gym',
      blocks: [
        warmUp(),
        b('Deceleration', 12, 'time', '10 m sprint-to-stop × 6, then 5-10-5 shuttle × 4'),
        b('Lateral bounds and depth jumps', 10, 'check', 'Bounds 3 × 5 each side, depth jumps 3 × 3'),
        b('Back squat + box jumps', 15, 'weightReps', '4 × 5, each set followed by 3 box jumps', 'backSquat'),
        b('Single-leg RDL', 7, 'weightReps', '3 × 8'),
        b('Bench 185 max reps', 5, 'weightReps', '185 lbs for max reps × 2', 'bench'),
        b('Dumbbell incline', 5, 'weightReps', '3 × 10'),
        b('Rows', 6, 'weightReps', '3 × 10'),
        b('Core', 5, 'check'),
      ],
    },
    {
      weekday: 5,
      title: 'Court: agility',
      kind: 'court',
      blocks: [warmUp(), b('Lane agility', 8, 'time', 'Timed × 4'), b('Reactive shuttle', 7, 'time', 'Partner-cued × 6'), hoops()],
    },
    {
      weekday: 6,
      title: 'Full body C: jumps and acceleration',
      kind: 'gym',
      blocks: [
        warmUp(),
        b('Hill or sled sprints', 10, 'check', '× 6'),
        b('Approach jumps', 6, 'height', '4 × 3'),
        b('Standing vertical', 6, 'height', '3 × 3'),
        b('Front squat or step-ups', 12, 'weightReps', '4 × 5', 'frontSquat'),
        b('Nordic curls', 6, 'reps', '3 × 5'),
        b('Dumbbell bench or push-ups', 8, 'weightReps', '3 × 12'),
        b('Pull-downs or rows', 6, 'weightReps', '3 × 10'),
        b('Calves', 5, 'check'),
        b('Optional hoops', 0, 'check'),
      ],
    },
    {
      weekday: 0,
      title: 'Court: hoops and conditioning',
      kind: 'court',
      blocks: [warmUp(), hoops(), b('Suicides', 20, 'count', '20 suicides')],
    },
  ]
}

export interface TestDef {
  key: TestKey
  label: string
  /** 'length' and 'weight' follow the unit settings; the rest are fixed. */
  unit: 'length' | 'weight' | 'sec' | 'reps' | '%'
  higherIsBetter: boolean
  defaultTarget: number | null
}

export const TESTS: TestDef[] = [
  { key: 'runningVert', label: 'Running (max) vertical', unit: 'length', higherIsBetter: true, defaultTarget: 40 },
  { key: 'standingVert', label: 'Standing vertical', unit: 'length', higherIsBetter: true, defaultTarget: 33 },
  { key: 'sprint34', label: 'Three-quarter court sprint', unit: 'sec', higherIsBetter: false, defaultTarget: 3.05 },
  { key: 'laneAgility', label: 'Lane agility', unit: 'sec', higherIsBetter: false, defaultTarget: 10.5 },
  { key: 'reactiveShuttle', label: 'Reactive shuttle', unit: 'sec', higherIsBetter: false, defaultTarget: 2.75 },
  { key: 'bench185', label: 'Bench press 185 lbs', unit: 'reps', higherIsBetter: true, defaultTarget: 20 },
  { key: 'bodyFat', label: 'Body fat', unit: '%', higherIsBetter: false, defaultTarget: 6 },
  { key: 'bodyWeight', label: 'Body weight', unit: 'weight', higherIsBetter: true, defaultTarget: null },
]

export const LIFTS: { key: LiftKey; label: string }[] = [
  { key: 'trapBar', label: 'Trap bar deadlift' },
  { key: 'backSquat', label: 'Back squat' },
  { key: 'frontSquat', label: 'Front squat' },
  { key: 'bench', label: 'Bench press' },
]

export function defaultSettings(): Settings {
  return {
    id: 'settings',
    weightUnit: 'lbs',
    lengthUnit: 'in',
    appearance: 'auto',
    palette: 'hardwood',
    restSeconds: 90,
    targets: Object.fromEntries(TESTS.map((t) => [t.key, t.defaultTarget])) as Record<TestKey, number | null>,
    jumpWeek: 1,
    jumpAnchorMonday: mondayOf(todayISO()),
    lastBackupAt: null,
    backupNudgeDismissedAt: null,
  }
}
