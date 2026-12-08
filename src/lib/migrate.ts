// Turns Training Tracker (v1/v2) data into Hoops Lab data. Used by the database upgrade and when importing an old backup file.
import type { LiftKey, LoggedSet, Metric, Session, Settings, TestEntry, TestKey } from '../types'
import { defaultSettings, emptyTargets } from '../seed'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Old = any

const OLD_LIFTS: Record<string, LiftKey | undefined> = { bench: 'bench', backSquat: 'backSquat', trapBar: 'trapBar' }
const OLD_TESTS: Record<string, TestKey | undefined> = {
  standingVert: 'standingVert',
  sprint34: 'sprint34',
  laneAgility: 'laneAgility',
  bodyWeight: 'bodyWeight',
}

export function isOldSession(s: Old): boolean {
  return Array.isArray(s?.blocks) && !Array.isArray(s?.exercises)
}

export function migrateSession(s: Old): Session {
  if (!isOldSession(s)) return s as Session
  return {
    ...(s.id != null ? { id: s.id } : {}),
    date: s.date,
    weekday: s.weekday,
    title: s.title,
    minutes: s.minutes ?? 0,
    completed: !!s.completed,
    ...(s.note ? { note: s.note } : {}),
    updatedAt: s.updatedAt ?? Date.now(),
    exercises: (s.blocks as Old[]).map((b) => {
      const metric: Metric = b.metric === 'count' ? 'reps' : b.metric
      const logs: LoggedSet[] = (b.sets ?? []).map((x: Old) => ({
        id: x.id,
        at: x.at,
        ...(x.weight != null ? { weight: x.weight } : {}),
        ...(x.reps != null ? { reps: x.reps } : x.count != null ? { reps: x.count } : {}),
        ...(x.seconds != null ? { seconds: x.seconds } : {}),
        ...(x.inches != null ? { inches: x.inches } : {}),
        ...(x.pr ? { pr: true } : {}),
      }))
      const liftKey = OLD_LIFTS[b.liftKey]
      return {
        exId: b.blockId,
        name: b.name,
        sets: Math.max(1, logs.length),
        reps: b.detail ?? '',
        metric,
        restSec: 90,
        module: 'fullUpper' as const,
        ...(metric === 'check' ? { minutes: b.plannedMinutes ?? 0, sets: 0 } : {}),
        ...(liftKey ? { liftKey } : {}),
        done: !!b.done,
        logs,
      }
    }),
  }
}

/** Old test results whose test still exists come across; the rest stay stored but hidden. */
export function migrateTest(t: Old): TestEntry | Old {
  if (Array.isArray(t?.tries)) return t
  const key = OLD_TESTS[t.key]
  if (!key) return t
  return { ...t, key, tries: [t.value] }
}

export function migrateSettings(s: Old): Settings {
  const d = defaultSettings()
  if (!s) return d
  if ('appName' in s) return { ...d, ...s, targets: { ...d.targets, ...s.targets } }
  const targets = emptyTargets()
  for (const [oldKey, key] of Object.entries(OLD_TESTS)) if (key && s.targets?.[oldKey] != null) targets[key] = s.targets[oldKey]
  return {
    ...d,
    weightUnit: s.weightUnit ?? d.weightUnit,
    lengthUnit: s.lengthUnit ?? d.lengthUnit,
    appearance: s.appearance ?? d.appearance,
    palette: s.palette ?? d.palette,
    targets,
    programWeek: s.jumpWeek ?? d.programWeek,
    programAnchorMonday: s.jumpAnchorMonday ?? d.programAnchorMonday,
    lastBackupAt: s.lastBackupAt ?? null,
    backupNudgeDismissedAt: s.backupNudgeDismissedAt ?? null,
  }
}
