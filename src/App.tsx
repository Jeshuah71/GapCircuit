import { FleetPanel } from './components/FleetPanel'
import { ParameterPanel } from './components/ParameterPanel'
import { PendingPanel } from './components/PendingPanel'
import { PlaybackControls } from './components/PlaybackControls'
import { RouteMap } from './components/RouteMap'
import {
  DEFAULT_CONFIG,
  DEFAULT_PLAYBACK_SPEED,
  DEFAULT_ROUTE,
  PARAM_LIMITS,
  PLAYBACK_SPEEDS,
} from './data/defaultScenario'
import { useSimulationPlayback } from './hooks/useSimulationPlayback'
import './App.css'

function App() {
  const sim = useSimulationPlayback(DEFAULT_ROUTE, DEFAULT_CONFIG, DEFAULT_PLAYBACK_SPEED)
  const { state } = sim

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
                Meridian City · {state.route.stops.length} stops · clockwise loop
              </p>
            </div>
          </div>
          <div className="map-frame">
            <RouteMap state={state} />
          </div>
          <ol className="stop-legend" aria-label="Stops">
            {state.route.stops.map((stop) => (
              <li key={stop.id}>{stop.name}</li>
            ))}
          </ol>
        </section>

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
          <PendingPanel />
        </aside>

        <div className="fleet-area">
          <FleetPanel buses={state.buses} routeLength={state.route.length} />
        </div>
      </main>

      <footer className="footer">
        Movement comes from the TransitFlow engine. Passengers, dwell time, traffic, holding,
        and metrics are not implemented yet.
      </footer>
    </div>
  )
}

export default App
