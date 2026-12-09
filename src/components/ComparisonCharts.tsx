import { Suspense, lazy, memo, useEffect } from 'react'
import type { HistoryPoint } from '../hooks/comparison'
import { ChartErrorBoundary } from './ChartErrorBoundary'

type Props = { history: HistoryPoint[] }

const loadChartGrid = () => import('./ComparisonChartGrid')
/** Recharts lives in its own chunk, fetched once there is something to chart. */
const ChartGrid = lazy(loadChartGrid)

/**
 * Card shell for the strategy charts. Memoised: the dashboard re-renders every
 * animation frame, but `history` only changes identity when a sample is added
 * (every simulated minute), so the charts re-render only then.
 */
function ComparisonChartsShell({ history }: Props) {
  const started = history.length > 0
  useEffect(() => {
    // Prefetch after the first sample so the chunk is ready when the second arrives.
    // A failed prefetch is ignored here: React.lazy makes its own request, and
    // ChartErrorBoundary shows the failure without affecting the rest of the dashboard.
    if (started) loadChartGrid().catch(() => undefined)
  }, [started])

  return (
    <section className="card" aria-labelledby="charts-heading">
      <div className="card-head">
        <h2 id="charts-heading">Performance over time</h2>
        <span className="muted">Sampled every simulated minute</span>
      </div>
      {history.length < 2 ? (
        <p className="hint empty" data-testid="charts-empty">
          Charts appear after two simulated minutes. Start or step the simulation.
        </p>
      ) : (
        <ChartErrorBoundary>
          <Suspense
            fallback={
              <p className="hint empty" data-testid="charts-loading" role="status">
                Loading charts…
              </p>
            }
          >
            <ChartGrid history={history} />
          </Suspense>
        </ChartErrorBoundary>
      )}
    </section>
  )
}

export const ComparisonCharts = memo(ComparisonChartsShell)
