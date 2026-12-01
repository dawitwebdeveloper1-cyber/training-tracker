import type { LoggedSet, Metric, Settings } from '../types'
import { fmt, lengthIn, lengthLabel, lengthOut, parseNum, weightIn, weightLabel, weightOut } from '../lib/units'
import { NumberInput } from './ui'

export interface SetValues {
  weight: string
  reps: string
  seconds: string
  height: string
  count: string
}

export const emptyValues: SetValues = { weight: '', reps: '', seconds: '', height: '', count: '' }

export function valuesFromSet(set: LoggedSet, s: Settings): SetValues {
  return {
    weight: set.weight != null ? fmt(weightOut(set.weight, s)) : '',
    reps: set.reps != null ? String(set.reps) : '',
    seconds: set.seconds != null ? fmt(set.seconds, 2) : '',
    height: set.inches != null ? fmt(lengthOut(set.inches, s)) : '',
    count: set.count != null ? String(set.count) : '',
  }
}

/** Turn typed values into canonical set fields, or null if something required is missing. */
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
    case 'time': {
      const seconds = pos(parseNum(v.seconds))
      return seconds ? { seconds } : null
    }
    case 'height': {
      const h = pos(parseNum(v.height))
      return h ? { inches: lengthIn(h, s) } : null
    }
    case 'count': {
      const count = pos(parseNum(v.count))
      return count ? { count: Math.round(count) } : null
    }
    case 'check':
      return null
  }
}

export function SetForm({ metric, values, onChange, settings }: { metric: Metric; values: SetValues; onChange: (v: SetValues) => void; settings: Settings }) {
  const field = (key: keyof SetValues, label: string, suffix?: string) => (
    <NumberInput label={label} suffix={suffix} value={values[key]} onChange={(e) => onChange({ ...values, [key]: e.target.value })} />
  )
  switch (metric) {
    case 'weightReps':
      return (
        <div className="flex gap-2">
          {field('weight', 'Weight', weightLabel(settings))}
          {field('reps', 'Reps')}
        </div>
      )
    case 'reps':
      return field('reps', 'Reps')
    case 'time':
      return field('seconds', 'Time', 's')
    case 'height':
      return field('height', 'Height', lengthLabel(settings))
    case 'count':
      return field('count', 'Count')
    case 'check':
      return null
  }
}
