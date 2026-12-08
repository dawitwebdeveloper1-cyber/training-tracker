import type { JumpTag, LiftKey, Metric, Module, PlanExercise, PlanDay, Settings, SwapGroup, TestKey } from './types'
import { mondayOf, todayISO } from './lib/date'
import { uid } from './lib/uid'

// Rest defaults: 2–3 min after jumps, sprints and heavy sets; 60–90 s for everything else.
export const REST = { sprint: 120, jump: 150, heavy: 180, main: 150, mid: 90, light: 75, small: 60 }

interface Extra {
  perSide?: boolean
  liftKey?: LiftKey
  legLift?: boolean
  tag?: JumpTag
  swap?: SwapGroup
  note?: string
}

/** A set-based exercise. */
const ex = (name: string, sets: number, reps: string, metric: Metric, restSec: number, module: Module, extra: Extra = {}): PlanExercise => ({
  id: uid(),
  name,
  sets,
  reps,
  metric,
  restSec,
  module,
  ...extra,
})

/** A fixed-length block (no sets): warm-up, drills, basketball. */
const block = (name: string, minutes: number, module: Module, note?: string): PlanExercise => ({
  id: uid(),
  name,
  sets: 0,
  reps: '',
  metric: 'check',
  restSec: 0,
  module,
  minutes,
  ...(note ? { note } : {}),
})

const sprints = () => ex('3/4-court sprint', 4, '1', 'time', REST.sprint, 'speed', { tag: 'sprint', note: 'First, while fresh. Full rest.' })
const approach = () =>
  ex('Running approach jumps', 3, '3 max', 'height', REST.jump, 'speed', { tag: 'approach', note: 'Log your highest reach / touch. Full rest.' })

export function defaultPlan(): PlanDay[] {
  return [
    {
      weekday: 1,
      title: 'Basketball: speed and court',
      exercises: [
        block('Warm-up', 10, 'warmup'),
        sprints(),
        approach(),
        block('Speed, agility, deceleration and lateral drills', 20, 'speed'),
        block('Court work', 45, 'court'),
      ],
    },
    {
      weekday: 2,
      title: 'Full upper + core',
      exercises: [
        ex('Bench press', 4, '6', 'weightReps', REST.main, 'fullUpper', { liftKey: 'bench' }),
        ex('Lat pulldown', 4, '8', 'weightReps', REST.mid, 'fullUpper', { liftKey: 'latPulldown' }),
        ex('Seated DB shoulder press', 3, '8', 'weightReps', REST.mid, 'fullUpper', { swap: 'shoulderPress' }),
        ex('Seated cable row', 3, '10', 'weightReps', REST.light, 'fullUpper', { swap: 'row' }),
        ex('Incline DB press', 3, '10', 'weightReps', REST.light, 'fullUpper', { swap: 'inclinePress' }),
        ex('Lateral raises', 3, '15', 'weightReps', REST.small, 'fullUpper', { swap: 'lateralRaise' }),
        ex('Face pulls', 3, '15', 'weightReps', REST.small, 'fullUpper', { swap: 'rearDelt' }),
        ex('Barbell curls', 3, '10', 'weightReps', REST.small, 'fullUpper', { swap: 'biceps' }),
        ex('Tricep pushdowns', 3, '12', 'weightReps', REST.small, 'fullUpper', { swap: 'triceps' }),
        ex('Ab wheel', 3, '10', 'reps', REST.small, 'core', { swap: 'abs' }),
        ex('Plank', 3, '45 s', 'hold', REST.small, 'core'),
      ],
    },
    { weekday: 3, title: 'Rest', exercises: [] },
    {
      weekday: 4,
      title: 'Jumps + heavy legs + core',
      exercises: [
        ex('Depth jumps', 3, '4', 'check', REST.jump, 'jumpsLegs', {
          tag: 'depth',
          note: 'Off the step (~12–18 in): step off, land, jump up instantly.',
        }),
        ex('Single-leg jumps', 3, '5 / leg', 'check', REST.jump, 'jumpsLegs', { tag: 'plyo', perSide: true }),
        ex('Back squat + box jumps', 4, '5', 'weightReps', REST.heavy, 'jumpsLegs', {
          liftKey: 'backSquat',
          legLift: true,
          tag: 'contrast',
          note: 'About 30 s after each set: 3 max box jumps (~30 in).',
        }),
        ex('RDL', 3, '8', 'weightReps', REST.main, 'jumpsLegs', { liftKey: 'rdl', legLift: true }),
        ex('Bulgarian split squat', 3, '8 / leg', 'weightReps', REST.mid, 'jumpsLegs', { perSide: true, legLift: true }),
        ex('Calf raises', 3, '12', 'weightReps', REST.small, 'jumpsLegs', { swap: 'calves' }),
        ex('Hanging knee raises', 3, '12', 'reps', REST.small, 'core', { swap: 'abs' }),
        ex('Plank', 3, '45 s', 'hold', REST.small, 'core'),
      ],
    },
    {
      weekday: 5,
      title: 'Basketball, then light upper',
      exercises: [
        block('Basketball', 60, 'court'),
        ex('DB bench', 3, '10', 'weightReps', REST.light, 'lightUpper', { swap: 'chestLight' }),
        ex('Cable row', 3, '10', 'weightReps', REST.light, 'lightUpper', { swap: 'row' }),
        ex('Lateral raises', 3, '15', 'weightReps', REST.small, 'lightUpper', { swap: 'lateralRaise' }),
        ex('Hammer curls', 3, '12', 'weightReps', REST.small, 'lightUpper', { swap: 'biceps' }),
        ex('Overhead tricep extension', 3, '12', 'weightReps', REST.small, 'lightUpper', { swap: 'triceps' }),
        ex('Wrist curls', 3, '15', 'weightReps', REST.small, 'lightUpper', { swap: 'wrist' }),
      ],
    },
    {
      weekday: 6,
      title: 'Basketball + speed + conditioning',
      exercises: [
        block('Warm-up', 10, 'warmup'),
        sprints(),
        approach(),
        block('Speed and agility drills', 15, 'speed'),
        block('Basketball', 60, 'court'),
        { ...ex('Suicides', 1, '20 (total time)', 'time', 0, 'conditioning', { note: 'Log the total time, or add a set for each one.' }), minutes: 20 },
      ],
    },
    {
      weekday: 0,
      title: 'Jumps + heavy legs + short upper',
      exercises: [
        ex('Box jumps', 4, '6', 'check', REST.sprint, 'jumpsLegs', { tag: 'plyo' }),
        ex('Broad jumps', 3, '5', 'distance', REST.sprint, 'jumpsLegs', { tag: 'plyo', note: 'Log your longest jump each set.' }),
        ex('Trap bar deadlift', 4, '5', 'weightReps', REST.heavy, 'jumpsLegs', { liftKey: 'trapBar', legLift: true }),
        ex('Walking lunges', 3, '10 / leg', 'weightReps', REST.mid, 'jumpsLegs', { perSide: true, legLift: true, swap: 'lunge' }),
        ex('Leg curls', 3, '10', 'weightReps', REST.light, 'jumpsLegs', { legLift: true, swap: 'hamstring' }),
        ex('Calf raises', 3, '12', 'weightReps', REST.small, 'jumpsLegs', { swap: 'calves' }),
        ex('Incline DB press', 3, '10', 'weightReps', REST.light, 'lightUpper', { swap: 'inclinePress' }),
        ex('Lat pulldown', 3, '10', 'weightReps', REST.mid, 'lightUpper', { liftKey: 'latPulldown' }),
        ex('Lateral raises', 3, '15', 'weightReps', REST.small, 'lightUpper', { swap: 'lateralRaise' }),
        ex('DB curls', 3, '12', 'weightReps', REST.small, 'lightUpper', { swap: 'biceps' }),
        ex('Hanging leg raises', 3, '10', 'reps', REST.small, 'core', { swap: 'abs' }),
        ex('Cable crunches', 3, '12', 'weightReps', REST.small, 'core', { swap: 'abs' }),
      ],
    },
  ]
}

/** Similar exercises for each accessory family (swap suggestions pick the next one not already in the plan). */
export const SWAP_LIBRARY: Record<SwapGroup, string[]> = {
  inclinePress: ['Incline DB press', 'Incline barbell press', 'Low-incline DB press', 'Incline machine press'],
  shoulderPress: ['Seated DB shoulder press', 'Landmine press', 'Arnold press', 'Half-kneeling DB press'],
  row: ['Seated cable row', 'Cable row', 'Chest-supported DB row', 'One-arm DB row', 'Machine row'],
  lateralRaise: ['Lateral raises', 'Cable lateral raises', 'Lean-away lateral raises'],
  rearDelt: ['Face pulls', 'Reverse pec deck', 'Rear-delt cable fly'],
  biceps: ['Barbell curls', 'Hammer curls', 'DB curls', 'EZ-bar curls', 'Incline DB curls', 'Cable curls'],
  triceps: ['Tricep pushdowns', 'Overhead tricep extension', 'Rope pushdowns', 'Skull crushers', 'Cable kickbacks'],
  chestLight: ['DB bench', 'Push-ups (weighted)', 'Cable chest press', 'DB floor press'],
  wrist: ['Wrist curls', 'Reverse wrist curls', 'Plate pinch holds'],
  calves: ['Calf raises', 'Single-leg calf raises', 'Seated calf raises'],
  hamstring: ['Leg curls', 'Seated leg curls', 'Swiss-ball leg curls'],
  lunge: ['Walking lunges', 'Reverse lunges', 'Step-ups'],
  abs: ['Ab wheel', 'Hanging knee raises', 'Hanging leg raises', 'Cable crunches', 'Dead bugs', 'Pallof press'],
}

export interface TestDef {
  key: TestKey
  label: string
  short: string
  /** 'length' and 'weight' follow the unit settings; the rest are fixed. */
  unit: 'length' | 'weight' | 'sec' | 'reps'
  higherIsBetter: boolean
  /** e1RM tests take one heavy set (weight × reps) instead of tries. */
  kind: 'tries' | 'e1rm' | 'single'
  liftKey?: LiftKey
  how: string
}

export const TESTS: TestDef[] = [
  {
    key: 'standingVert',
    label: 'Standing vertical',
    short: 'Standing vert',
    unit: 'length',
    higherIsBetter: true,
    kind: 'tries',
    how: 'Stand side-on to a wall and mark your standing reach. From a standstill, both feet, no step, jump and touch as high as you can. Vertical = highest touch − standing reach. Rest 1 min between tries.',
  },
  {
    key: 'approachTouch',
    label: 'Max approach touch',
    short: 'Approach touch',
    unit: 'length',
    higherIsBetter: true,
    kind: 'tries',
    how: 'Take your normal 2–4 step approach and jump as high as you can. Measure your highest touch from the floor (wall marks, net tape or a vertical tester). Enter the touch height. Full rest between tries. Set your standing reach in Settings to see this as an approach vertical too.',
  },
  {
    key: 'sprint34',
    label: '3/4-court sprint',
    short: '3/4 sprint',
    unit: 'sec',
    higherIsBetter: false,
    kind: 'tries',
    how: 'Baseline to the far free-throw line (75 ft). Start still, one foot on the line. Someone starts the phone timer on your first move and stops it as your chest crosses the line. Timing yourself: film it and read the time off the video. 2–3 min rest between tries.',
  },
  {
    key: 'laneAgility',
    label: 'Lane agility',
    short: 'Lane agility',
    unit: 'sec',
    higherIsBetter: false,
    kind: 'tries',
    how: 'Start at the top-left corner of the lane. Sprint to the baseline, slide right across, backpedal to the free-throw line, slide left to the start. Touch the corner, then do it all the other way. Stop the timer when you get back. Full rest between tries.',
  },
  {
    key: 'shuttle5105',
    label: '5-10-5 shuttle',
    short: '5-10-5',
    unit: 'sec',
    higherIsBetter: false,
    kind: 'tries',
    how: 'Straddle a line with two more lines 5 yards each side. Sprint 5 yd to one side and touch the line, sprint 10 yd to the other line and touch it, then sprint 5 yd back through the middle. Time from first move to finish. Switch the starting side between tries.',
  },
  {
    key: 'broadJump',
    label: 'Broad jump',
    short: 'Broad jump',
    unit: 'length',
    higherIsBetter: true,
    kind: 'tries',
    how: 'Toes behind a line, swing your arms and jump forward as far as you can. Land on both feet and hold it. Measure from the line to the back of your closest heel.',
  },
  {
    key: 'maxPushups',
    label: 'Max push-ups',
    short: 'Push-ups',
    unit: 'reps',
    higherIsBetter: true,
    kind: 'tries',
    how: 'Body straight, chest to a fist height off the floor, full lockout at the top. Stop when your form breaks. One all-out try is enough; rest at least 5 min before another.',
  },
  {
    key: 'maxPullups',
    label: 'Max pull-ups',
    short: 'Pull-ups',
    unit: 'reps',
    higherIsBetter: true,
    kind: 'tries',
    how: 'Start from a dead hang, palms facing away. Chin over the bar, then all the way back down. No kipping or swinging. One all-out try is enough; rest at least 5 min before another.',
  },
  {
    key: 'benchE1rm',
    label: 'Bench press (est. 1RM)',
    short: 'Bench 1RM',
    unit: 'weight',
    higherIsBetter: true,
    kind: 'e1rm',
    liftKey: 'bench',
    how: 'No need to max out. Use a recent heavy set of 3–6 good reps (about 1 rep left in the tank). Enter the weight and reps; the app estimates your 1-rep max with the Epley formula.',
  },
  {
    key: 'squatE1rm',
    label: 'Back squat (est. 1RM)',
    short: 'Squat 1RM',
    unit: 'weight',
    higherIsBetter: true,
    kind: 'e1rm',
    liftKey: 'backSquat',
    how: 'No need to max out. Use a recent heavy set of 3–6 good reps (about 1 rep left in the tank). Enter the weight and reps; the app estimates your 1-rep max with the Epley formula.',
  },
  {
    key: 'trapBarE1rm',
    label: 'Trap bar deadlift (est. 1RM)',
    short: 'Trap bar 1RM',
    unit: 'weight',
    higherIsBetter: true,
    kind: 'e1rm',
    liftKey: 'trapBar',
    how: 'No need to max out. Use a recent heavy set of 3–6 good reps (about 1 rep left in the tank). Enter the weight and reps; the app estimates your 1-rep max with the Epley formula.',
  },
  {
    key: 'bodyWeight',
    label: 'Bodyweight',
    short: 'Bodyweight',
    unit: 'weight',
    higherIsBetter: true,
    kind: 'single',
    how: 'In the morning, after the bathroom and before eating. Same scale every time.',
  },
]

export const LIFTS: { key: LiftKey; label: string }[] = [
  { key: 'bench', label: 'Bench press' },
  { key: 'latPulldown', label: 'Lat pulldown' },
  { key: 'backSquat', label: 'Back squat' },
  { key: 'trapBar', label: 'Trap bar deadlift' },
  { key: 'rdl', label: 'RDL' },
]

export const emptyTargets = () => Object.fromEntries(TESTS.map((t) => [t.key, null])) as Record<TestKey, number | null>

export function defaultSettings(): Settings {
  const monday = mondayOf(todayISO())
  return {
    id: 'settings',
    appName: 'Hoops Lab',
    weightUnit: 'lbs',
    lengthUnit: 'in',
    appearance: 'auto',
    palette: 'hardwood',
    targets: emptyTargets(),
    standingReach: null,
    programWeek: 1,
    programAnchorMonday: monday,
    startMonday: monday,
    swaps: null,
    //          Sun     Mon    Tue      Wed   Thu    Fri    Sat
    courtDays: ['no', 'yes', 'maybe', 'no', 'yes', 'yes', 'yes'],
    gymDays: [true, false, true, false, true, true, false],
    schoolDays: [false, true, true, true, true, true, false],
    schoolDayMaxMin: 120,
    weekendMaxMin: 240,
    dailyGoals: { pushups: 100, pullups: 50, situps: 100 },
    lastBackupAt: null,
    backupNudgeDismissedAt: null,
  }
}
