import type { BusStop } from '../simulation/types'
import { TRAFFIC_COLORS, formatClock, trafficLevel } from './format'

type Props = {
  stops: BusStop[]
  factors: number[]
  currentTime: number
  windowLength: number
  variability: number
}

const LEVEL_TEXT = { free: 'Free flow', slowed: 'Slowed', congested: 'Congested' } as const

/** Pre-generated traffic conditions in effect right now, per route segment. */
export function TrafficPanel({ stops, factors, currentTime, windowLength, variability }: Props) {
  const windowStart = Math.floor(currentTime / windowLength) * windowLength
  return (
    <section className="card" aria-labelledby="traffic-heading">
      <div className="card-head">
        <h2 id="traffic-heading">Traffic</h2>
        <span className="muted" data-testid="traffic-window">
          {formatClock(windowStart)}–{formatClock(windowStart + windowLength)}
        </span>
      </div>
      <ul className="traffic-list">
        {stops.map((stop, i) => {
          const factor = factors[i] ?? 1
          const level = trafficLevel(factor)
          const next = stops[(i + 1) % stops.length]
          return (
            <li key={stop.id} className="traffic-row" data-testid="traffic-row" data-level={level}>
              <span className="traffic-name">
                {stop.name} <span className="muted">→</span> {next.name}
              </span>
              <span className="meter traffic-meter" aria-hidden="true">
                <span className="meter-fill" style={{ width: `${factor * 100}%`, background: TRAFFIC_COLORS[level] }} />
              </span>
              <span className="traffic-value">{Math.round(factor * 100)}%</span>
              <span className={`traffic-level level-${level}`}>{LEVEL_TEXT[level]}</span>
            </li>
          )
        })}
      </ul>
      <p className="hint">
        Speed as a share of free flow. Conditions are generated from the seed before the run
        (up to {Math.round(variability * 100)}% slowdown) and change every {Math.round(windowLength / 60)} minutes;
        both strategies will face exactly the same traffic.
      </p>
    </section>
  )
}
