import { db } from '../db'
import type { DailyLog, PlanDay, Session, Settings, TestEntry, WeekPlan } from '../types'
import { defaultPlan } from '../seed'
import { todayISO } from './date'
import { migrateSession, migrateSettings, migrateTest } from './migrate'

export interface Backup {
  app: 'hoops-lab'
  version: 3
  exportedAt: string
  sessions: Session[]
  tests: TestEntry[]
  plan: PlanDay[]
  settings: Settings[]
  weeks: WeekPlan[]
  daily: DailyLog[]
  /** Old shooting sessions from Training Tracker, kept as they were. */
  hoops: unknown[]
}

const TABLES = () => [db.sessions, db.tests, db.plan, db.settings, db.weeks, db.daily, db.table('hoops')]

export async function snapshot(): Promise<Backup> {
  return db.transaction('r', TABLES(), async () => ({
    app: 'hoops-lab' as const,
    version: 3 as const,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    tests: await db.tests.toArray(),
    plan: await db.plan.toArray(),
    settings: await db.settings.toArray(),
    weeks: await db.weeks.toArray(),
    daily: await db.daily.toArray(),
    hoops: await db.table('hoops').toArray(),
  }))
}

export async function exportBackup(): Promise<void> {
  const data = await snapshot()
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `hoops-lab-backup-${todayISO()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  await db.settings.update('settings', { lastBackupAt: Date.now() })
}

/** Parse and sanity-check a backup file (Hoops Lab, or an old Training Tracker one); throws a readable error if it isn't one. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't valid JSON.")
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = data as any
  const lists = ['sessions', 'tests', 'plan', 'settings'].every((k) => Array.isArray(d?.[k]))
  if (d?.app === 'hoops-lab' && lists) {
    return { ...d, weeks: d.weeks ?? [], daily: d.daily ?? [], hoops: d.hoops ?? [] }
  }
  if (d?.app === 'training-tracker' && lists) {
    // Old app: bring sessions, tests and settings across; the old weekly plan is replaced by the Hoops Lab plan.
    return {
      app: 'hoops-lab',
      version: 3,
      exportedAt: d.exportedAt,
      sessions: d.sessions.map(migrateSession),
      tests: d.tests.map(migrateTest),
      plan: defaultPlan(),
      settings: [migrateSettings(d.settings[0])],
      weeks: [],
      daily: [],
      hoops: d.hoops ?? [],
    }
  }
  throw new Error("That file isn't a Hoops Lab backup.")
}

/** Replace everything with the backup, in one transaction (all or nothing). */
export async function restore(data: Backup): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    await Promise.all(TABLES().map((t) => t.clear()))
    await db.sessions.bulkAdd(data.sessions)
    await db.tests.bulkAdd(data.tests)
    await db.plan.bulkAdd(data.plan)
    await db.settings.bulkAdd(data.settings)
    await db.weeks.bulkAdd(data.weeks)
    await db.daily.bulkAdd(data.daily)
    await db.table('hoops').bulkAdd(data.hoops)
  })
}
