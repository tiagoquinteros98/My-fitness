import { formatDate } from '../lib/dates'
import type { WeightEntry } from '../types'

interface Props {
  data: WeightEntry[]
  goal?: number
  label?: string
  unit?: string
  /** Line color (CSS color); defaults to the text color. */
  color?: string
  /** Draw each reading faint and the 7-day average as the line (body weight). */
  trend?: boolean
}

const W = 340
const H = 180
const PAD = { top: 12, right: 12, bottom: 24, left: 36 }

export default function WeightChart({ data, goal, label = 'Evolución del peso', unit = 'kg', color, trend = false }: Props) {
  const points = data.slice(-30)
  const values = points.map((p) => p.kg).concat(goal ? [goal] : [])
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (max - min < 2) {
    min -= 1
    max += 1
  }
  const pad = (max - min) * 0.1
  min = Math.floor(min - pad)
  max = Math.ceil(max + pad)

  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW)
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * innerH
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')
  const ticks = [min, (min + max) / 2, max]
  // 7-day average at each reading: the signal above the day-to-day noise.
  const average = points.map((p) => {
    const from = Date.parse(p.date) - 6 * 86_400_000
    const window = points.filter((q) => Date.parse(q.date) >= from && q.date <= p.date)
    return window.reduce((a, q) => a + q.kg, 0) / window.length
  })
  const trendPath = average.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      style={color ? ({ '--chart-line': color } as React.CSSProperties) : undefined}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
          <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="axis">
            {Math.round(t * 10) / 10}
          </text>
        </g>
      ))}
      {goal && (
        <line x1={PAD.left} x2={W - PAD.right} y1={y(goal)} y2={y(goal)} className="goal-line" />
      )}
      <path d={path} className={trend ? 'line raw' : 'line'} />
      {trend && points.length > 1 && <path d={trendPath} className="trend" />}
      {points.map((p, i) => (
        <circle key={p.id} cx={x(i)} cy={y(p.kg)} r={trend ? 2.5 : 3.5} className={trend ? 'dot raw' : 'dot'}>
          <title>
            {formatDate(p.date)}: {p.kg} {unit}
          </title>
        </circle>
      ))}
      <text x={PAD.left} y={H - 6} className="axis">
        {formatDate(points[0].date)}
      </text>
      {points.length > 1 && (
        <text x={W - PAD.right} y={H - 6} textAnchor="end" className="axis">
          {formatDate(points[points.length - 1].date)}
        </text>
      )}
    </svg>
  )
}
