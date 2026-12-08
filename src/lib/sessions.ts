import { db } from '../db'
import type { LoggedSet, PlanDay, Session, Settings } from '../types'
import { applyProgram, isSetPR, programWeek, setsFor, totalMinutes } from './calc'
import { weekdayOf } from './date'

/** A fresh session for a day, with this week's jump program applied. */
export function sessionFromPlan(day: PlanDay, date: string, s: Settings): Session {
  const p = programWeek(s, date)
  const exercises = day.exercises.map(({ id, ...e }) => applyProgram({ ...e, exId: id, done: false, logs: [] }, p))
  return {
    date,
    weekday: weekdayOf(date),
    title: day.title,
    exercises,
    minutes: totalMinutes(exercises),
    completed: false,
    updatedAt: Date.now(),
  }
}

/** Read-modify-write one session atomically. */
export async function updateSession(id: number, change: (s: Session) => void): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    if (!s) return
    change(s)
    s.updatedAt = Date.now()
    await db.sessions.put(s)
  })
}

/** Add or replace a set; returns whether it's a new personal record. */
export async function saveSet(sessionId: number, exIndex: number, set: LoggedSet): Promise<boolean> {
  let pr = false
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(sessionId)
    if (!s) return
    const e = s.exercises[exIndex]
    pr = isSetPR(set, e, setsFor(e, await db.sessions.toArray()))
    const saved: LoggedSet = { ...set, ...(pr ? { pr: true } : {}) }
    if (!pr) delete saved.pr
    const i = e.logs.findIndex((x) => x.id === set.id)
    if (i >= 0) e.logs[i] = saved
    else e.logs.push(saved)
    // Every planned set logged → tick the exercise off.
    if (e.sets > 0 && e.logs.length >= e.sets) e.done = true
    s.updatedAt = Date.now()
    await db.sessions.put(s)
  })
  return pr
}

export async function deleteSet(sessionId: number, exIndex: number, setId: string): Promise<() => Promise<void>> {
  const before = await db.sessions.get(sessionId)
  const logs = before?.exercises[exIndex]?.logs ?? []
  const index = logs.findIndex((x) => x.id === setId)
  const removed = logs[index]
  await updateSession(sessionId, (x) => {
    x.exercises[exIndex].logs = x.exercises[exIndex].logs.filter((y) => y.id !== setId)
  })
  return () =>
    updateSession(sessionId, (x) => {
      if (removed) x.exercises[exIndex].logs.splice(index, 0, removed)
    })
}
