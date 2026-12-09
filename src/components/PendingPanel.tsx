const METRICS = [
  { name: 'Average passenger wait', detail: 'Needs passenger arrivals and boarding.' },
  { name: 'Headway variability', detail: 'Needs the metrics module.' },
  { name: 'Bunching indicator', detail: 'Needs the metrics module.' },
]

/** Placeholders for engine features that do not exist yet. Shows no numbers on purpose. */
export function PendingPanel() {
  return (
    <section className="card" aria-labelledby="pending-heading" data-testid="pending-panel">
      <div className="card-head">
        <h2 id="pending-heading">Strategy comparison</h2>
        <span className="badge">Not implemented</span>
      </div>
      <p className="hint">
        Traditional vs. headway-based holding will be compared here on identical demand once the
        engine supports passengers, dwell time, holding, and metrics. No figures are shown until
        they come from the simulation.
      </p>
      <div className="metric-grid">
        {METRICS.map((m) => (
          <div key={m.name} className="metric-tile">
            <span className="metric-name">{m.name}</span>
            <span className="metric-value" aria-label="not available">
              —
            </span>
            <span className="metric-detail">{m.detail}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
