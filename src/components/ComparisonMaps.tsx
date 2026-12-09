import type { PerformanceMetrics } from '../simulation/metrics'
import type { SimulationState } from '../simulation/types'
import { TRAFFIC_COLORS, formatWait } from './format'
import { RouteMap } from './RouteMap'

type Side = { title: string; state: SimulationState; metrics: PerformanceMetrics }
type Props = { sides: [Side, Side]; trafficFactors: number[] }

const pct = (x: number | null) => (x === null ? '—' : `${(x * 100).toFixed(0)}%`)

/** The two synchronized city maps, side by side on desktop, stacked on mobile. */
export function ComparisonMaps({ sides, trafficFactors }: Props) {
  const stops = sides[0].state.route.stops
  return (
    <section className="card maps-card" aria-labelledby="maps-heading">
      <div className="card-head">
        <div>
          <h2 id="maps-heading">{sides[0].state.route.name}: two strategies, same city</h2>
          <p className="muted">
            Identical riders, traffic, fleet, and starting positions. The only difference is the holding rule.
          </p>
        </div>
      </div>
      <div className="maps-grid">
        {sides.map((side) => (
          <figure key={side.state.config.strategy} className="map-pane" data-testid={`map-${side.state.config.strategy}`}>
            <figcaption className="map-caption">
              <span className={`strategy-dot strategy-${side.state.config.strategy}`} aria-hidden="true" />
              <strong>{side.title}</strong>
              <span className="map-kpis">
                <span>
                  Avg wait <b>{side.metrics.averageBoardingWait === null ? '—' : formatWait(side.metrics.averageBoardingWait)}</b>
                </span>
                <span>
                  Bunching <b>{pct(side.metrics.headway.bunchingRate)}</b>
                </span>
                <span>
                  Waiting <b>{side.metrics.passengers.waiting}</b>
                </span>
              </span>
            </figcaption>
            <div className="map-frame">
              <RouteMap state={side.state} trafficFactors={trafficFactors} compact label={side.title} />
            </div>
          </figure>
        ))}
      </div>
      <div className="maps-footer">
        <ol className="stop-key" aria-label="Stops">
          {stops.map((stop, i) => (
            <li key={stop.id}>
              <span className="stop-num">{i + 1}</span>
              {stop.name}
              {i === 0 ? <span className="muted"> · control stop</span> : null}
            </li>
          ))}
        </ol>
        <ul className="map-legend" aria-label="Map legend">
          <li>
            <span className="swatch" style={{ background: TRAFFIC_COLORS.slowed }} /> Slowed traffic
          </li>
          <li>
            <span className="swatch" style={{ background: TRAFFIC_COLORS.congested }} /> Congested
          </li>
          <li>
            <span className="legend-ring" /> Ring = occupancy
          </li>
          <li>
            <span className="legend-filled" /> Filled = stopped (boarding, holding, or queued)
          </li>
          <li>
            <span className="legend-queue">3</span> Riders waiting at stop
          </li>
        </ul>
      </div>
    </section>
  )
}
