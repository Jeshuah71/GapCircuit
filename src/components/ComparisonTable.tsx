import type { PerformanceMetrics } from '../simulation/metrics'
import { formatClock } from './format'
import { comparisonRows, type ComparisonRow } from './comparisonRows'

type Props = { baseline: PerformanceMetrics; optimized: PerformanceMetrics }

const VERDICT = {
  better: { icon: '▲', text: 'Better' },
  worse: { icon: '▼', text: 'Worse' },
  same: { icon: '=', text: 'Same' },
  'n/a': { icon: '', text: '—' },
} as const

/** Live side-by-side metrics with absolute and relative differences. */
export function ComparisonTable({ baseline, optimized }: Props) {
  const rows = comparisonRows(baseline, optimized)
  const judged = rows.filter((r) => r.direction !== null && r.diff.verdict !== 'n/a')
  const better = judged.filter((r) => r.diff.verdict === 'better')
  const worse = judged.filter((r) => r.diff.verdict === 'worse')

  return (
    <section className="card" aria-labelledby="compare-heading">
      <div className="card-head">
        <h2 id="compare-heading">Headway holding vs. traditional</h2>
        <span className="muted">at {formatClock(baseline.time)}</span>
      </div>
      {baseline.time === 0 || judged.length === 0 ? (
        <p className="hint summary">Run the simulation to compare. No figures are shown until they come from the engine.</p>
      ) : (
        <p className="summary" data-testid="comparison-summary">
          <span className="verdict verdict-better">{better.length} better</span>
          <span className="verdict verdict-worse">{worse.length} worse</span>
          <span className="muted">
            {worse.length > 0 ? `Worse: ${worse.map((r) => r.label.toLowerCase()).join(', ')}.` : 'No metric is worse so far.'}
          </span>
        </p>
      )}
      <div className="table-scroll">
        <table className="compare-table" data-testid="comparison-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">
                <span className="strategy-dot strategy-baseline" aria-hidden="true" /> Traditional
              </th>
              <th scope="col">
                <span className="strategy-dot strategy-optimized" aria-hidden="true" /> Holding
              </th>
              <th scope="col">Difference</th>
              <th scope="col">Change</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.id} row={r} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Difference = holding − traditional. Holding time is a cost: it is never counted as an improvement.
        Bunching = headway under ¼ of the scheduled headway.
      </p>
    </section>
  )
}

function Row({ row }: { row: ComparisonRow }) {
  const { diff, format } = row
  const verdict = row.direction === null ? 'n/a' : diff.verdict
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±')
  return (
    <tr data-testid={`row-${row.id}`} data-verdict={verdict}>
      <th scope="row">
        {row.label}
        {row.hint ? <span className="row-hint">{row.hint}</span> : null}
      </th>
      <td>{diff.baseline === null ? '—' : format(diff.baseline)}</td>
      <td>{diff.optimized === null ? '—' : format(diff.optimized)}</td>
      <td>{diff.difference === null ? '—' : `${sign(diff.difference)}${format(Math.abs(diff.difference))}`}</td>
      <td>
        {diff.relativeChange === null
          ? '—'
          : `${sign(diff.relativeChange)}${Math.abs(diff.relativeChange * 100).toFixed(1)}%`}
      </td>
      <td>
        {verdict === 'n/a' ? (
          <span className="muted">—</span>
        ) : (
          <span className={`verdict verdict-${verdict}`}>
            <span aria-hidden="true">{VERDICT[verdict].icon}</span> {VERDICT[verdict].text}
          </span>
        )}
      </td>
    </tr>
  )
}
