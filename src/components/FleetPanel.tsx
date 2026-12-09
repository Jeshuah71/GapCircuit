import type { Bus } from '../simulation/types'
import { busColor, formatMeters } from './format'

type Props = { buses: Bus[]; routeLength: number }

const STATUS_TEXT: Record<Bus['status'], string> = {
  moving: 'Moving',
  boarding: 'Boarding',
  holding: 'Holding',
}

/** Live fleet table. Every number comes straight from the engine's Bus objects. */
export function FleetPanel({ buses, routeLength }: Props) {
  return (
    <section className="card" aria-labelledby="fleet-heading">
      <div className="card-head">
        <h2 id="fleet-heading">Fleet</h2>
        <span className="muted">{buses.length} buses</span>
      </div>
      <ul className="fleet" data-testid="fleet-list">
        {buses.map((bus) => {
          const load = bus.capacity > 0 ? bus.passengers.length / bus.capacity : 0
          return (
            <li key={bus.id} className="fleet-row" data-testid="fleet-row">
              <span className="fleet-id" style={{ background: busColor(bus.id) }}>
                {bus.id}
              </span>
              <span className="fleet-main">
                <span className="fleet-pos">{formatMeters(bus.position)}</span>
                <span className="muted">{((bus.position / routeLength) * 100).toFixed(1)}% of loop</span>
              </span>
              <span className="fleet-occ">
                <span className="fleet-occ-text" data-testid="occupancy">
                  {bus.passengers.length} / {bus.capacity}
                </span>
                <span className="meter" aria-hidden="true">
                  <span className="meter-fill" style={{ width: `${load * 100}%`, background: busColor(bus.id) }} />
                </span>
              </span>
              <span className={`fleet-status status-${bus.status}`}>{STATUS_TEXT[bus.status]}</span>
            </li>
          )
        })}
      </ul>
      <p className="hint">
        Occupancy is read from each bus in the engine. Passenger generation and boarding are not
        implemented yet, so every bus currently reports 0 riders.
      </p>
    </section>
  )
}
