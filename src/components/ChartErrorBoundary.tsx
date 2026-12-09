import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { failed: boolean }

/**
 * Contains failures of the chart panel only: a rejected lazy chunk download
 * or a Recharts render error. The maps, metrics, configuration, and playback
 * live outside this boundary, so they keep running.
 */
export class ChartErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('GapCircuit: performance charts failed to load.', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="chart-error" role="alert" data-testid="charts-error">
        <p className="chart-error-title">Charts are unavailable</p>
        <p className="chart-error-body">
          The chart module could not be loaded, which may be due to a network problem. The simulation, maps, and metrics
          table are unaffected and keep updating. Reload the page to try again.
        </p>
      </div>
    )
  }
}
