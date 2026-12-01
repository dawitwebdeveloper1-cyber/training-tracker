import { db } from '../db'
import type { HoopsSession, PlanDay, Session, Settings, TestEntry } from '../types'
import { todayISO } from './date'

export interface Backup {
  app: 'training-tracker'
  version: 1
  exportedAt: string
  sessions: Session[]
  hoops: HoopsSession[]
  tests: TestEntry[]
  plan: PlanDay[]
  settings: Settings[]
}

export async function snapshot(): Promise<Backup> {
  return db.transaction('r', [db.sessions, db.hoops, db.tests, db.plan, db.settings], async () => ({
    app: 'training-tracker' as const,
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    hoops: await db.hoops.toArray(),
    tests: await db.tests.toArray(),
    plan: await db.plan.toArray(),
    settings: await db.settings.toArray(),
  }))
}

export async function exportBackup(): Promise<void> {
  const data = await snapshot()
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `training-backup-${todayISO()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  await db.settings.update('settings', { lastBackupAt: Date.now() })
}

/** Parse and sanity-check a backup file; throws a readable error if it isn't one. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't valid JSON.")
  }
  const d = data as Partial<Backup>
  if (
    d?.app !== 'training-tracker' ||
    !Array.isArray(d.sessions) ||
    !Array.isArray(d.hoops) ||
    !Array.isArray(d.tests) ||
    !Array.isArray(d.plan) ||
    !Array.isArray(d.settings)
  ) {
    throw new Error("That file isn't a Training Tracker backup.")
  }
  return d as Backup
}

/** Replace everything with the backup, in one transaction (all or nothing). */
export async function restore(data: Backup): Promise<void> {
  await db.transaction('rw', [db.sessions, db.hoops, db.tests, db.plan, db.settings], async () => {
    await Promise.all([db.sessions.clear(), db.hoops.clear(), db.tests.clear(), db.plan.clear(), db.settings.clear()])
    await db.sessions.bulkAdd(data.sessions)
    await db.hoops.bulkAdd(data.hoops)
    await db.tests.bulkAdd(data.tests)
    await db.plan.bulkAdd(data.plan)
    await db.settings.bulkAdd(data.settings)
  })
}
