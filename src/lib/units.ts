import type { Settings } from '../types'

const KG_PER_LB = 0.45359237
const CM_PER_IN = 2.54

export const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp

/** Trim trailing zeros: 185.0 → "185", 3.10 → "3.1". */
export const fmt = (n: number, dp = 1) => String(round(n, dp))

export function weightOut(lbs: number, s: Settings): number {
  return s.weightUnit === 'kg' ? lbs * KG_PER_LB : lbs
}
export function weightIn(value: number, s: Settings): number {
  return s.weightUnit === 'kg' ? value / KG_PER_LB : value
}
export function lengthOut(inches: number, s: Settings): number {
  return s.lengthUnit === 'cm' ? inches * CM_PER_IN : inches
}
export function lengthIn(value: number, s: Settings): number {
  return s.lengthUnit === 'cm' ? value / CM_PER_IN : value
}

export const weightLabel = (s: Settings) => s.weightUnit
export const lengthLabel = (s: Settings) => (s.lengthUnit === 'cm' ? 'cm' : 'in')

/** Parse a user-typed number; empty or invalid → undefined. */
export function parseNum(v: string): number | undefined {
  if (v.trim() === '') return undefined
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}
