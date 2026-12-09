import type { Bus, BusStop } from '../simulation/types'
import { busColor, formatMeters } from './format'

type Props = { buses: Bus[]; stops: BusStop[] }

const STATUS_TEXT: Record<Bus['status'], string> = {
  moving: 'Moving',
  boarding: 'Boarding',
  holding: 'Holding',
}

/** Live fleet table. Every number comes straight from the engine's Bus objects. */
export function FleetPanel({ buses, stops }: Props) {
  return (
    <section className="card" aria-labelledby="fleet-heading">
      <div className="card-head">
        <h2 id="fleet-heading">Fleet</h2>
        <span className="muted">{buses.length} buses</span>
      </div>
      <ul className="fleet" data-testid="fleet-list">
        {buses.map((bus) => {
          const load = bus.capacity > 0 ? bus.passengers.length / bus.capacity : 0
          const where =
            bus.currentStopIndex !== null
              ? `At ${stops[bus.currentStopIndex].name}`
              : `Next: ${stops[bus.nextStopIndex].name}`
          return (
            <li key={bus.id} className="fleet-row" data-testid="fleet-row" data-status={bus.status}>
              <span className="fleet-id" style={{ background: busColor(bus.id) }}>
                {bus.id}
              </span>
              <span className="fleet-main">
                <span className="fleet-pos">{formatMeters(bus.position)}</span>
                <span className="muted fleet-where">{where}</span>
              </span>
              <span className="fleet-occ">
                <span className="fleet-occ-text" data-testid="occupancy">
                  {bus.passengers.length} / {bus.capacity}
                </span>
                <span className="meter" aria-hidden="true">
                  <span
                    className="meter-fill"
                    style={{ width: `${Math.min(1, load) * 100}%`, background: busColor(bus.id) }}
                  />
                </span>
              </span>
              <span className={`fleet-status status-${bus.status}`} data-testid="bus-status">
                {STATUS_TEXT[bus.status]}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="hint">
        Occupancy, status, and position come from each bus in the engine. Buses stop only when
        someone alights or boards; dwell time grows with the number of riders.
      </p>
    </section>
  )
}
