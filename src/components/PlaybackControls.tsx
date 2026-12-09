import type { PlaybackStatus } from '../hooks/playback'
import { formatClock } from './format'

type Props = {
  status: PlaybackStatus
  currentTime: number
  duration: number
  timeStep: number
  speed: number
  speeds: readonly number[]
  onStart: () => void
  onPause: () => void
  onStep: () => void
  onReset: () => void
  onSpeedChange: (speed: number) => void
}

const STATUS_LABEL: Record<PlaybackStatus, string> = {
  ready: 'Ready',
  running: 'Running',
  paused: 'Paused',
  finished: 'Finished',
}

export function PlaybackControls(props: Props) {
  const { status, currentTime, duration, timeStep, speed, speeds } = props
  const running = status === 'running'
  const finished = status === 'finished'
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0

  return (
    <section className="card" aria-labelledby="playback-heading">
      <div className="card-head">
        <h2 id="playback-heading">Playback</h2>
        <span className={`status-pill status-${status}`} data-testid="playback-status">
          {STATUS_LABEL[status]}
        </span>
      </div>

      <div className="clock">
        <span className="clock-label">Simulation time</span>
        <span className="clock-value" data-testid="sim-clock" aria-live="off">
          {formatClock(currentTime)}
        </span>
        <span className="clock-sub">of {formatClock(duration)} · step {timeStep} s</span>
        <div
          className="progress"
          role="progressbar"
          aria-label="Simulation progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      <div className="button-row">
        {running ? (
          <button type="button" className="btn btn-primary" onClick={props.onPause}>
            <PauseIcon /> Pause
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={props.onStart} disabled={finished}>
            <PlayIcon /> {status === 'paused' ? 'Resume' : 'Start'}
          </button>
        )}
        <button type="button" className="btn" onClick={props.onStep} disabled={finished}>
          <StepIcon /> Step
        </button>
        <button type="button" className="btn" onClick={props.onReset}>
          <ResetIcon /> Reset
        </button>
      </div>

      <div className="field">
        <span className="field-label" id="speed-label">
          Playback speed
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="speed-label">
          {speeds.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === speed}
              className={s === speed ? 'segment active' : 'segment'}
              onClick={() => props.onSpeedChange(s)}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

const iconProps = { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true } as const

function PlayIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 2.5v11l9.5-5.5z" fill="currentColor" />
    </svg>
  )
}
function PauseIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
    </svg>
  )
}
function StepIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 2.5v11l7.5-5.5z" fill="currentColor" />
      <rect x="11.5" y="2.5" width="2" height="11" rx="1" fill="currentColor" />
    </svg>
  )
}
function ResetIcon() {
  return (
    <svg {...iconProps}>
      <path
        d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
