import { db } from '../db'
import type { LoggedSet, PlanDay, Session } from '../types'
import { planMinutes, isSetPR } from './calc'
import { weekdayOf } from './date'

export function sessionFromPlan(day: PlanDay, date: string): Session {
  return {
    date,
    weekday: weekdayOf(date),
    title: day.title,
    kind: day.kind,
    plannedMinutes: planMinutes(day),
    blocks: day.blocks.map((b) => ({
      blockId: b.id,
      name: b.name,
      detail: b.detail,
      plannedMinutes: b.minutes,
      metric: b.metric,
      ...(b.liftKey ? { liftKey: b.liftKey } : {}),
      done: false,
      sets: [],
    })),
    timerStartedAt: null,
    elapsedMs: 0,
    minutes: 0,
    completed: false,
    updatedAt: Date.now(),
  }
}

export function elapsedOf(s: Session, now = Date.now()): number {
  return s.elapsedMs + (s.timerStartedAt ? now - s.timerStartedAt : 0)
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
export async function saveSet(sessionId: number, blockIndex: number, set: LoggedSet): Promise<boolean> {
  let pr = false
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(sessionId)
    if (!s) return
    const block = s.blocks[blockIndex]
    const others = (await db.sessions.toArray()).filter((x) => x.id !== sessionId)
    // Same session counts too (e.g. Thursday has two bench blocks).
    const sameSession = s.blocks
      .filter((b) => b.metric === block.metric && (block.liftKey ? b.liftKey === block.liftKey : b.name.toLowerCase() === block.name.toLowerCase()))
      .flatMap((b) => b.sets)
    pr = isSetPR(set, block, others, sameSession)
    const saved = { ...set, pr }
    const i = block.sets.findIndex((x) => x.id === set.id)
    if (i >= 0) block.sets[i] = saved
    else block.sets.push(saved)
    s.updatedAt = Date.now()
    await db.sessions.put(s)
  })
  return pr
}

export async function deleteSet(sessionId: number, blockIndex: number, setId: string): Promise<() => Promise<void>> {
  const s = await db.sessions.get(sessionId)
  const sets = s?.blocks[blockIndex]?.sets ?? []
  const index = sets.findIndex((x) => x.id === setId)
  const removed = sets[index]
  await updateSession(sessionId, (x) => {
    x.blocks[blockIndex].sets = x.blocks[blockIndex].sets.filter((y) => y.id !== setId)
  })
  return () =>
    updateSession(sessionId, (x) => {
      if (removed) x.blocks[blockIndex].sets.splice(index, 0, removed)
    })
}
