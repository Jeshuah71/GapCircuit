import type { BusStop, SimulationEvent } from '../simulation/types'
import { busColor, formatClock } from './format'

type Props = { events: SimulationEvent[]; stops: BusStop[] }

/** Most recent stop services reported by the engine, newest first. */
export function EventLog({ events, stops }: Props) {
  const stopName = (id: number) => stops.find((s) => s.id === id)?.name ?? `Stop ${id}`
  return (
    <div>
      <h3 className="subhead">Recent stop activity</h3>
      {events.length === 0 ? (
        <p className="hint empty">No stop activity yet. Start or step the simulation.</p>
      ) : (
        <ol className="event-list" data-testid="event-list">
          {events.slice(0, 8).map((e) => (
            <li key={`${e.kind}-${e.busId}-${e.time}`} className="event-row" data-testid="event-row">
              <span className="event-time">{formatClock(e.time)}</span>
              <span className="event-bus" style={{ background: busColor(e.busId) }}>
                {e.busId}
              </span>
              <span className="event-text">
                <strong>{stopName(e.stopId)}</strong>
                {e.kind === 'stop-service' ? (
                  <span className="muted">
                    {' '}
                    {serviceSummary(e.boarded, e.alighted, e.dwellTime)}
                    {e.leftBehind > 0 ? <span className="event-warn"> · {e.leftBehind} left behind</span> : null}
                  </span>
                ) : e.kind === 'hold' ? (
                  <span className="muted">
                    {' '}
                    holds for {e.holdTime.toFixed(1)} s
                    {e.headway !== null ? ` (headway ${e.headway.toFixed(0)} s, ${e.reference})` : ''}
                  </span>
                ) : (
                  <span className="muted"> queues {e.waitTime.toFixed(1)} s behind bus ahead</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function serviceSummary(boarded: number, alighted: number, dwell: number): string {
  const parts: string[] = []
  if (boarded > 0) parts.push(`+${boarded} on`)
  if (alighted > 0) parts.push(`−${alighted} off`)
  parts.push(dwell > 0 ? `${dwell.toFixed(1)} s dwell` : 'no stop')
  return parts.join(' · ')
}
