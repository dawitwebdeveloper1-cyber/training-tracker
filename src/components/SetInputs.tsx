import type { LoggedSet, Metric, Settings } from '../types'
import { fmt, lengthIn, lengthLabel, lengthOut, parseNum, weightIn, weightLabel, weightOut } from '../lib/units'
import { NumberInput } from './ui'

export interface SetValues {
  weight: string
  reps: string
  seconds: string
  length: string
}

export const emptyValues: SetValues = { weight: '', reps: '', seconds: '', length: '' }

export function valuesFromSet(set: LoggedSet | undefined, s: Settings): SetValues {
  if (!set) return emptyValues
  return {
    weight: set.weight != null ? fmt(weightOut(set.weight, s), 2) : '',
    reps: set.reps != null ? String(set.reps) : '',
    seconds: set.seconds != null ? fmt(set.seconds, 2) : '',
    length: set.inches != null ? fmt(lengthOut(set.inches, s), 2) : '',
  }
}

/** Typed values → canonical set fields, or null if something required is missing. */
export function setFromValues(v: SetValues, metric: Metric, s: Settings): Omit<LoggedSet, 'id' | 'at'> | null {
  const pos = (x: number | undefined) => (x != null && x > 0 ? x : undefined)
  switch (metric) {
    case 'weightReps': {
      const reps = pos(parseNum(v.reps))
      const weight = parseNum(v.weight)
      if (!reps || (weight != null && weight < 0)) return null
      return { reps: Math.round(reps), ...(weight ? { weight: weightIn(weight, s) } : {}) }
    }
    case 'reps': {
      const reps = pos(parseNum(v.reps))
      return reps ? { reps: Math.round(reps) } : null
    }
    case 'time':
    case 'hold': {
      const seconds = pos(parseNum(v.seconds))
      return seconds ? { seconds } : null
    }
    case 'height':
    case 'distance': {
      const l = pos(parseNum(v.length))
      return l ? { inches: lengthIn(l, s) } : null
    }
    case 'check':
      return {}
  }
}

export function SetInputs({ metric, values, onChange, settings }: { metric: Metric; values: SetValues; onChange: (v: SetValues) => void; settings: Settings }) {
  const field = (key: keyof SetValues, label: string, suffix?: string, numeric = false) => (
    <NumberInput
      label={label}
      suffix={suffix}
      value={values[key]}
      inputMode={numeric ? 'numeric' : 'decimal'}
      onChange={(e) => onChange({ ...values, [key]: e.target.value })}
    />
  )
  switch (metric) {
    case 'weightReps':
      return (
        <div className="flex gap-2">
          {field('weight', 'Weight', weightLabel(settings))}
          {field('reps', 'Reps', undefined, true)}
        </div>
      )
    case 'reps':
      return field('reps', 'Reps', undefined, true)
    case 'time':
      return field('seconds', 'Time', 's')
    case 'hold':
      return field('seconds', 'Held for', 's')
    case 'height':
      return field('length', 'Highest reach / touch', lengthLabel(settings))
    case 'distance':
      return field('length', 'Distance', lengthLabel(settings))
    case 'check':
      return null
  }
}
