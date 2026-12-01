import { formatDate, parseISO } from '../lib/date'

export interface Point {
  date: string
  value: number
}

interface Props {
  points: Point[]
  target?: number | null
  format?: (v: number) => string
  label: string
}

const W = 320
const H = 140
const PAD = { l: 38, r: 10, t: 12, b: 22 }

/** Small dependency-free line chart. Dashed line = target. */
export function LineChart({ points, target, format = (v) => String(Math.round(v * 10) / 10), label }: Props) {
  if (points.length === 0) return <p className="py-6 text-center text-sm text-muted">No data yet</p>
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const values = sorted.map((p) => p.value)
  if (target != null) values.push(target)
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (min === max) {
    min -= 1
    max += 1
  }
  const span = max - min
  min -= span * 0.08
  max += span * 0.08

  const t0 = parseISO(sorted[0].date).getTime()
  const t1 = parseISO(sorted[sorted.length - 1].date).getTime()
  const x = (d: string) => (t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((parseISO(d).getTime() - t0) / (t1 - t0)) * (W - PAD.l - PAD.r))
  const y = (v: number) => PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b)
  const path = sorted.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const last = sorted[sorted.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
      {[max - span * 0.08, min + span * 0.08].map((v, i) => (
        <g key={i}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
          <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize={10} fill="var(--muted)">
            {format(v)}
          </text>
        </g>
      ))}
      {target != null && (
        <g>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} stroke="var(--muted)" strokeWidth={1.2} strokeDasharray="4 4" />
          <text x={W - PAD.r} y={y(target) - 4} textAnchor="end" fontSize={10} fill="var(--muted)">
            target {format(target)}
          </text>
        </g>
      )}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      {sorted.map((p, i) => (
        <circle
          key={i}
          cx={x(p.date)}
          cy={y(p.value)}
          r={p === last ? 4 : 2.6}
          fill={p === last ? 'var(--accent)' : 'var(--surface)'}
          stroke="var(--accent)"
          strokeWidth={1.6}
        />
      ))}
      <text x={PAD.l} y={H - 6} fontSize={10} fill="var(--muted)">
        {formatDate(sorted[0].date, { month: 'short', day: 'numeric' })}
      </text>
      {sorted.length > 1 && (
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize={10} fill="var(--muted)">
          {formatDate(last.date, { month: 'short', day: 'numeric' })}
        </text>
      )}
    </svg>
  )
}
