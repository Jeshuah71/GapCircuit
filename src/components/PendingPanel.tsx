const PENDING = [
  { name: 'Headway-based holding', detail: 'Algorithm not implemented; strategy disabled.' },
  { name: 'Headway variability', detail: 'Needs the metrics module.' },
  { name: 'Bunching indicator', detail: 'Needs the metrics module.' },
  { name: 'Traditional vs. holding', detail: 'Needs both strategies on identical inputs.' },
]

/** Placeholders for features that do not exist yet. Shows no numbers on purpose. */
export function PendingPanel() {
  return (
    <section className="card" aria-labelledby="pending-heading" data-testid="pending-panel">
      <div className="card-head">
        <h2 id="pending-heading">Strategy comparison</h2>
        <span className="badge">Not implemented</span>
      </div>
      <p className="hint">
        Only traditional operation runs today. The comparison will appear here once holding and
        the metrics module exist. No figures are shown until they come from the simulation.
      </p>
      <div className="metric-grid">
        {PENDING.map((m) => (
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
