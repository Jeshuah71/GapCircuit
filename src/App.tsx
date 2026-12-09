import { ComparisonCharts } from './components/ComparisonCharts'
import { ComparisonMaps } from './components/ComparisonMaps'
import { ComparisonTable } from './components/ComparisonTable'
import { DetailPanel } from './components/DetailPanel'
import { ParameterPanel } from './components/ParameterPanel'
import { PlaybackControls } from './components/PlaybackControls'
import { TrafficPanel } from './components/TrafficPanel'
import {
  DEFAULT_CONFIG,
  DEFAULT_PLAYBACK_SPEED,
  DEFAULT_ROUTE,
  PARAM_LIMITS,
  PLAYBACK_SPEEDS,
} from './data/defaultScenario'
import { useComparisonPlayback } from './hooks/useComparisonPlayback'
import { CONTROL_STOP_INDEX } from './simulation/holding'
import { computeMetrics } from './simulation/metrics'
import { currentTrafficFactors } from './simulation/selectors'
import './App.css'

function App() {
  const sim = useComparisonPlayback(DEFAULT_ROUTE, DEFAULT_CONFIG, DEFAULT_PLAYBACK_SPEED)
  const { baseline, optimized, history } = sim.comparison
  // Traffic is a shared external input: identical for both strategies.
  const trafficFactors = currentTrafficFactors(baseline)
  const baselineMetrics = computeMetrics(baseline)
  const optimizedMetrics = computeMetrics(optimized)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          {/* Circular route with three evenly spaced vehicles: equal headways. */}
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true" data-testid="brand-logo">
            <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="3" />
            <circle cx="25.53" cy="21.5" r="3.6" fill="currentColor" stroke="#fff" strokeWidth="1.5" />
            <circle cx="6.47" cy="21.5" r="3.6" fill="currentColor" stroke="#fff" strokeWidth="1.5" />
            <circle cx="16" cy="5" r="3.6" fill="#f97316" stroke="#fff" strokeWidth="1.5" />
          </svg>
          <div>
            <h1>GapCircuit</h1>
            <p className="tagline">Deterministic transit simulation &amp; headway optimization</p>
          </div>
        </div>
        <span className="topbar-meta">Every second between buses matters.</span>
      </header>

      <main className="dashboard">
        <div className="area-playback">
          <PlaybackControls
            status={sim.status}
            currentTime={baseline.currentTime}
            duration={baseline.config.duration}
            timeStep={baseline.config.timeStep}
            speed={sim.speed}
            speeds={PLAYBACK_SPEEDS}
            onStart={sim.start}
            onPause={sim.pause}
            onStep={sim.step}
            onReset={sim.reset}
            onSpeedChange={sim.setSpeed}
          />
        </div>

        <div className="area-maps">
          <ComparisonMaps
            trafficFactors={trafficFactors}
            sides={[
              { title: 'Traditional', state: baseline, metrics: baselineMetrics },
              { title: 'Headway holding', state: optimized, metrics: optimizedMetrics },
            ]}
          />
        </div>

        <div className="area-main">
          <ComparisonTable baseline={baselineMetrics} optimized={optimizedMetrics} />
          <ComparisonCharts history={history} />
          <DetailPanel baseline={baseline} optimized={optimized} />
        </div>

        <aside className="area-side">
          <ParameterPanel
            config={sim.config}
            controlStopName={DEFAULT_ROUTE.stops[CONTROL_STOP_INDEX].name}
            routeLength={DEFAULT_ROUTE.length}
            stopCount={DEFAULT_ROUTE.stops.length}
            limits={PARAM_LIMITS}
            onChange={sim.updateConfig}
          />
          <TrafficPanel
            stops={baseline.route.stops}
            factors={trafficFactors}
            currentTime={baseline.currentTime}
            windowLength={baseline.inputs.traffic.windowLength}
            variability={baseline.config.traffic.variability}
          />
        </aside>
      </main>

      <footer className="footer">
        All figures are computed live by the GapCircuit engine from a seeded, deterministic simulation of a
        fictional city. Both strategies face identical passengers and traffic.
      </footer>
    </div>
  )
}

export default App
