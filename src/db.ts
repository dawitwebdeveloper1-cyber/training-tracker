import Dexie, { type EntityTable } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import type { DailyLog, PlanDay, Session, Settings, TestEntry, WeekPlan } from './types'
import { defaultPlan, defaultSettings } from './seed'
import { migrateSession, migrateSettings, migrateTest } from './lib/migrate'

// The database keeps its old name so everything already on the phone carries over to Hoops Lab.
export class TrainingDB extends Dexie {
  sessions!: EntityTable<Session, 'id'>
  tests!: EntityTable<TestEntry, 'id'>
  plan!: EntityTable<PlanDay, 'weekday'>
  settings!: EntityTable<Settings, 'id'>
  weeks!: EntityTable<WeekPlan, 'monday'>
  daily!: EntityTable<DailyLog, 'date'>

  constructor() {
    super('training-tracker')
    this.version(1).stores({
      sessions: '++id, date',
      hoops: '++id, date',
      tests: '++id, date, key',
      plan: 'weekday',
      settings: 'id',
    })
    this.version(2).stores({ weeks: 'monday' })
    // v3: Hoops Lab. New weekly plan, sessions log exercises, daily push-ups / pull-ups / sit-ups.
    // Old hoops shooting sessions stay stored (and in backups) but are no longer shown.
    this.version(3)
      .stores({ daily: 'date' })
      .upgrade(async (tx) => {
        await tx.table('plan').clear()
        await tx.table('plan').bulkAdd(defaultPlan())
        await tx.table('weeks').clear()
        await tx
          .table('sessions')
          .toCollection()
          .modify((s, ref) => void (ref.value = migrateSession(s)))
        await tx
          .table('tests')
          .toCollection()
          .modify((t, ref) => void (ref.value = migrateTest(t)))
        const old = await tx.table('settings').get('settings')
        await tx.table('settings').put(migrateSettings(old))
      })
    // First run only: preload the weekly plan and default settings.
    this.on('populate', (tx) => {
      tx.table('plan').bulkAdd(defaultPlan())
      tx.table('settings').add(defaultSettings())
    })
  }
}

export const db = new TrainingDB()

/** Settings with defaults filled in, so new fields never come back undefined. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(async () => {
    const s = await db.settings.get('settings')
    const d = defaultSettings()
    return s ? { ...d, ...s, targets: { ...d.targets, ...s.targets }, dailyGoals: { ...d.dailyGoals, ...s.dailyGoals } } : undefined
  })
}

export function updateSettings(patch: Partial<Settings>) {
  return db.settings.update('settings', patch)
}

export function usePlan(): PlanDay[] | undefined {
  return useLiveQuery(() => db.plan.toArray())
}

export function useWeeks(): WeekPlan[] | undefined {
  return useLiveQuery(() => db.weeks.toArray())
}
