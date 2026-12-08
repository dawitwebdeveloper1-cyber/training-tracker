import { db } from '../db'
import type { PlanDay, Settings, SwapRound, SwapSuggestion } from '../types'
import { SWAP_LIBRARY } from '../seed'
import { programWeek } from './calc'
import { daysBetween, WEEK_ORDER } from './date'

/** How many accessory swaps to suggest every 4 weeks. */
const PER_ROUND = 2

/**
 * Every 4 weeks (start of each phase, from the second phase on) pick a couple of smaller accessories
 * and suggest a similar exercise for each. Main lifts never change.
 */
export function makeSwapRound(plan: PlanDay[], s: Settings, today: string): SwapRound | null {
  const p = programWeek(s, today)
  if (p.phaseStart <= s.startMonday || p.weekInPhase > 2) return null
  if (s.swaps?.phaseStart === p.phaseStart) return null

  const inPlan = new Set(plan.flatMap((d) => d.exercises.map((e) => e.name.toLowerCase())))
  const seen = new Set<string>()
  const candidates = WEEK_ORDER.flatMap((wd) => plan.find((d) => d.weekday === wd)?.exercises ?? []).filter((e) => {
    if (!e.swap || e.liftKey || seen.has(e.name.toLowerCase())) return false
    seen.add(e.name.toLowerCase())
    return true
  })
  if (!candidates.length) return { phaseStart: p.phaseStart, items: [] }

  // Rotate through the accessories round by round, so each gets its turn.
  const round = Math.max(0, Math.round(daysBetween(s.startMonday, p.phaseStart) / 28))
  const items: SwapSuggestion[] = []
  for (let k = 0; k < candidates.length && items.length < PER_ROUND; k++) {
    const e = candidates[(round * PER_ROUND + k) % candidates.length]
    const family = SWAP_LIBRARY[e.swap!]
    const at = family.findIndex((n) => n.toLowerCase() === e.name.toLowerCase())
    const options = [...family.slice(at + 1), ...family.slice(0, Math.max(0, at))]
    const to = options.find((n) => !inPlan.has(n.toLowerCase()) && !items.some((i) => i.to === n))
    if (to) items.push({ from: e.name, to, status: 'pending' })
  }
  return { phaseStart: p.phaseStart, items }
}

/** Approve or skip one suggestion. Approving renames that exercise on every day it's planned (sets, reps and rest stay). */
export async function decideSwap(index: number, approve: boolean) {
  await db.transaction('rw', db.settings, db.plan, async () => {
    const s = await db.settings.get('settings')
    const item = s?.swaps?.items[index]
    if (!s?.swaps || !item || item.status !== 'pending') return
    item.status = approve ? 'approved' : 'skipped'
    if (approve) {
      await db.plan.toCollection().modify((d) => {
        d.exercises = d.exercises.map((e) => (e.name === item.from ? { ...e, name: item.to } : e))
      })
    }
    await db.settings.update('settings', { swaps: s.swaps })
  })
}
