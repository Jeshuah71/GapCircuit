import { memo } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { HistoryPoint } from '../hooks/comparison'
import { formatClock } from './format'

/*
 * Recharts part of the comparison charts. Loaded lazily by ComparisonCharts so
 * Recharts stays out of the initial bundle.
 */

type Props = { history: HistoryPoint[] }

/** Series colours: categorical slots 1–2 of the dataviz palette (validated: CVD ΔE 24.7, contrast ≥ 3:1). */
const SERIES = {
  baseline: { name: 'Traditional', color: '#eb6834' },
  optimized: { name: 'Headway holding', color: '#2a78d6' },
} as const

const AXIS = { stroke: '#cbd5e1', tick: { fill: '#64748b', fontSize: 11 } }

type ChartSpec = {
  id: string
  title: string
  note: string
  baselineKey: keyof HistoryPoint
  optimizedKey: keyof HistoryPoint
  format: (v: number) => string
}

const CHARTS: ChartSpec[] = [
  {
    id: 'wait',
    title: 'Average boarding wait',
    note: 'Cumulative since start, minutes',
    baselineKey: 'baselineWait',
    optimizedKey: 'optimizedWait',
    format: (v) => `${(v / 60).toFixed(1)} min`,
  },
  {
    id: 'cv',
    title: 'Headway variability (CV)',
    note: 'Cumulative, all stops; lower is more regular',
    baselineKey: 'baselineCV',
    optimizedKey: 'optimizedCV',
    format: (v) => v.toFixed(2),
  },
  {
    id: 'waiting',
    title: 'Passengers waiting at stops',
    note: 'Right now',
    baselineKey: 'baselineWaiting',
    optimizedKey: 'optimizedWaiting',
    format: (v) => Math.round(v).toLocaleString('en-US'),
  },
]

/** Re-renders only when a new history sample arrives (new array). */
function ChartGrid({ history }: Props) {
  return (
    <div className="chart-grid">
      {CHARTS.map((c) => (
        <figure key={c.id} className="chart" data-testid={`chart-${c.id}`}>
          <figcaption>
            <strong>{c.title}</strong>
            <span className="muted">{c.note}</span>
          </figcaption>
          <div className="chart-body">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(t: number) => formatClock(t).slice(0, 5)}
                  {...AXIS}
                />
                <YAxis width={52} tickFormatter={(v: number) => c.format(v)} {...AXIS} />
                <Tooltip
                  labelFormatter={(t) => formatClock(Number(t))}
                  formatter={(v) => (typeof v === 'number' ? c.format(v) : '—')}
                  contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                  labelStyle={{ color: '#0f172a', fontWeight: 600 }}
                  itemStyle={{ color: '#475569' }}
                />
                <Legend
                  iconType="plainline"
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: '#475569' }}>{value}</span>}
                />
                <Line
                  type="monotone"
                  dataKey={c.baselineKey}
                  name={SERIES.baseline.name}
                  stroke={SERIES.baseline.color}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey={c.optimizedKey}
                  name={SERIES.optimized.name}
                  stroke={SERIES.optimized.color}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      ))}
    </div>
  )
}

export default memo(ChartGrid)
