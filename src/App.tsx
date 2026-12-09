import { EventLog } from './components/EventLog'
import { FleetPanel } from './components/FleetPanel'
import { TRAFFIC_COLORS } from './components/format'
import { ParameterPanel } from './components/ParameterPanel'
import { PassengerStats } from './components/PassengerStats'
import { PendingPanel } from './components/PendingPanel'
import { PlaybackControls } from './components/PlaybackControls'
import { RouteMap } from './components/RouteMap'
import { TrafficPanel } from './components/TrafficPanel'
import {
  DEFAULT_CONFIG,
  DEFAULT_PLAYBACK_SPEED,
  DEFAULT_ROUTE,
  PARAM_LIMITS,
  PLAYBACK_SPEEDS,
} from './data/defaultScenario'
import { useSimulationPlayback } from './hooks/useSimulationPlayback'
import { currentTrafficFactors, passengerSummary } from './simulation/selectors'
import './App.css'

function App() {
  const sim = useSimulationPlayback(DEFAULT_ROUTE, DEFAULT_CONFIG, DEFAULT_PLAYBACK_SPEED)
  const { state } = sim
  const trafficFactors = currentTrafficFactors(state)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="3" y="7" width="26" height="18" rx="9" fill="none" stroke="currentColor" strokeWidth="3.5" />
            <circle cx="22" cy="7" r="4" fill="#f97316" stroke="#fff" strokeWidth="1.5" />
          </svg>
          <div>
            <h1>TransitFlow</h1>
            <p className="tagline">Bus bunching simulator</p>
          </div>
        </div>
        <span className="topbar-meta">Fictional city · client-side · deterministic</span>
      </header>

      <main className="layout">
        <section className="card map-card map-area" aria-labelledby="map-heading">
          <div className="card-head">
            <div>
              <h2 id="map-heading">{state.route.name}</h2>
              <p className="muted">
                Meridian City · {state.route.stops.length} stops · 8,000 m clockwise loop
              </p>
            </div>
          </div>
          <div className="map-frame">
            <RouteMap state={state} trafficFactors={trafficFactors} />
          </div>
          <ul className="map-legend" aria-label="Map legend">
            <li>
              <span className="swatch" style={{ background: TRAFFIC_COLORS.slowed }} /> Slowed traffic
            </li>
            <li>
              <span className="swatch" style={{ background: TRAFFIC_COLORS.congested }} /> Congested
            </li>
            <li>
              <span className="legend-ring" /> Badge ring = occupancy
            </li>
            <li>
              <span className="legend-filled" /> Filled badge = stopped at a stop
            </li>
          </ul>
          <ol className="stop-legend" aria-label="Stops">
            {state.route.stops.map((stop) => (
              <li key={stop.id}>
                {stop.name} <span className="muted">· {stop.waitingPassengers.length} waiting</span>
              </li>
            ))}
          </ol>
        </section>

        <div className="stats-area">
          <PassengerStats summary={passengerSummary(state)} />
        </div>

        <aside className="sidebar">
          <PlaybackControls
            status={sim.status}
            currentTime={state.currentTime}
            duration={state.config.duration}
            timeStep={state.config.timeStep}
            speed={sim.speed}
            speeds={PLAYBACK_SPEEDS}
            onStart={sim.start}
            onPause={sim.pause}
            onStep={sim.step}
            onReset={sim.reset}
            onSpeedChange={sim.setSpeed}
          />
          <ParameterPanel
            config={state.config}
            routeLength={state.route.length}
            stopCount={state.route.stops.length}
            limits={PARAM_LIMITS}
            onChange={sim.updateConfig}
          />
          <EventLog events={state.recentEvents} stops={state.route.stops} />
          <PendingPanel />
        </aside>

        <div className="fleet-area">
          <FleetPanel buses={state.buses} stops={state.route.stops} />
        </div>

        <div className="traffic-area">
          <TrafficPanel
            stops={state.route.stops}
            factors={trafficFactors}
            currentTime={state.currentTime}
            windowLength={state.inputs.traffic.windowLength}
            variability={state.config.traffic.variability}
          />
        </div>
      </main>

      <footer className="footer">
        Everything shown comes from the TransitFlow engine running traditional operation.
        Headway-based holding and comparison metrics are not implemented yet.
      </footer>
    </div>
  )
}

export default App
