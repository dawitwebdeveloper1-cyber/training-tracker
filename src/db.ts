import Dexie, { type EntityTable } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import type { HoopsSession, PlanDay, Session, Settings, TestEntry } from './types'
import { defaultPlan, defaultSettings } from './seed'

export class TrainingDB extends Dexie {
  sessions!: EntityTable<Session, 'id'>
  hoops!: EntityTable<HoopsSession, 'id'>
  tests!: EntityTable<TestEntry, 'id'>
  plan!: EntityTable<PlanDay, 'weekday'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    super('training-tracker')
    this.version(1).stores({
      sessions: '++id, date',
      hoops: '++id, date',
      tests: '++id, date, key',
      plan: 'weekday',
      settings: 'id',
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
    return s ? { ...d, ...s, targets: { ...d.targets, ...s.targets } } : undefined
  })
}

export function updateSettings(patch: Partial<Settings>) {
  return db.settings.update('settings', patch)
}

export function usePlan(): PlanDay[] | undefined {
  return useLiveQuery(() => db.plan.toArray())
}
