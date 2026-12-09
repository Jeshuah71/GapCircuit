import type { SimulationState } from '../simulation/types'
import { CityBackdrop } from './CityBackdrop'
import { TRAFFIC_COLORS, busColor, trafficLevel } from './format'
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  ROUTE_LAYOUT,
  loopPathD,
  outwardNormal,
  pointOnLoop,
  routePoint,
  segmentPoints,
} from './routeGeometry'

type Props = {
  state: SimulationState
  /** Current speed factor per segment (segment i runs from stop i to stop i+1). */
  trafficFactors: number[]
}

const ROUTE_COLOR = '#2457d6'
const ROUTE_D = loopPathD(ROUTE_LAYOUT)
const ARROW_FRACTIONS = [0.11, 0.36, 0.61, 0.86]
const LABEL_OFFSET = 26
const LABEL_H = 26
const COUNT_W = 42

/** Draws the route, traffic, stops, queues, and buses exactly as the engine state describes them. */
export function RouteMap({ state, trafficFactors }: Props) {
  const { route, buses } = state
  const stops = route.stops

  return (
    <svg
      className="route-map"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={`${route.name}: ${stops.length} stops, ${buses.length} buses`}
    >
      <CityBackdrop />

      <path d={ROUTE_D} fill="none" stroke="#ffffff" strokeWidth={22} strokeLinejoin="round" />
      {stops.map((stop, i) => {
        const factor = trafficFactors[i] ?? 1
        const level = trafficLevel(factor)
        const next = stops[(i + 1) % stops.length]
        return (
          <polyline
            key={stop.id}
            data-testid="traffic-segment"
            data-segment={i}
            data-factor={factor.toFixed(4)}
            data-level={level}
            points={segmentPoints(ROUTE_LAYOUT, stop.position, next.position, route.length)}
            fill="none"
            stroke={TRAFFIC_COLORS[level]}
            strokeOpacity={level === 'free' ? 0 : 0.55}
            strokeWidth={18}
            strokeLinejoin="round"
          />
        )
      })}
      <path d={ROUTE_D} fill="none" stroke={ROUTE_COLOR} strokeWidth={8} strokeLinejoin="round" />
      {ARROW_FRACTIONS.map((f) => {
        const p = pointOnLoop(ROUTE_LAYOUT, f)
        return (
          <path
            key={f}
            d="M -4 -4 L 2 0 L -4 4"
            transform={`translate(${p.x} ${p.y}) rotate(${p.heading})`}
            fill="none"
            stroke="#ffffff"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      })}

      {stops.map((stop, index) => {
        const p = routePoint(ROUTE_LAYOUT, stop.position, route.length)
        const n = outwardNormal(p.heading)
        const waiting = stop.waitingPassengers.length
        const nameW = stop.name.length * 7.1 + 34
        const w = nameW + COUNT_W
        const cx = p.x + n.x * (LABEL_OFFSET + w / 2)
        const cy = p.y + n.y * (LABEL_OFFSET + LABEL_H / 2)
        const left = cx - w / 2
        return (
          <g key={stop.id} data-testid="stop-marker" data-stop-id={stop.id} data-waiting={waiting}>
            <circle cx={p.x} cy={p.y} r={10} fill="#ffffff" stroke={ROUTE_COLOR} strokeWidth={3.5} />
            <text x={p.x} y={p.y} className="map-stop-number" textAnchor="middle" dominantBaseline="central">
              {index + 1}
            </text>
            <g className="map-stop-label">
              <rect x={left} y={cy - LABEL_H / 2} width={w} height={LABEL_H} rx={LABEL_H / 2} />
              <text x={left + 12} y={cy} dominantBaseline="central" className="map-stop-index">
                {index + 1}
              </text>
              <text x={left + 27} y={cy} dominantBaseline="central" className="map-stop-name">
                {stop.name}
              </text>
              <g className={waiting > 0 ? 'map-queue active' : 'map-queue'}>
                <rect x={left + nameW - 4} y={cy - 9} width={COUNT_W - 2} height={18} rx={9} />
                <circle cx={left + nameW + 6} cy={cy - 3} r={2.4} />
                <path d={`M ${left + nameW + 2} ${cy + 5} a 4 4 0 0 1 8 0 z`} />
                <text x={left + nameW + 14} y={cy} dominantBaseline="central" data-testid="stop-waiting">
                  {waiting}
                </text>
              </g>
            </g>
          </g>
        )
      })}

      {buses.map((bus) => {
        const p = routePoint(ROUTE_LAYOUT, bus.position, route.length)
        const n = outwardNormal(p.heading)
        const bx = p.x - n.x * 32
        const by = p.y - n.y * 32
        const color = busColor(bus.id)
        const load = bus.capacity > 0 ? bus.passengers.length / bus.capacity : 0
        const stopped = bus.status !== 'moving'
        return (
          <g
            key={bus.id}
            data-testid="bus"
            data-bus-id={bus.id}
            data-position={bus.position.toFixed(2)}
            data-status={bus.status}
            aria-label={`Bus ${bus.id}, ${bus.status}, ${bus.passengers.length} of ${bus.capacity} passengers`}
          >
            <line x1={p.x} y1={p.y} x2={bx} y2={by} stroke={color} strokeWidth={1.5} strokeOpacity={0.6} />
            <g transform={`translate(${p.x} ${p.y}) rotate(${p.heading})`}>
              <rect x={-17} y={-9} width={34} height={18} rx={5} fill={color} stroke="#ffffff" strokeWidth={2.5} />
              <rect x={8} y={-6} width={5} height={12} rx={1.5} fill="#ffffff" fillOpacity={0.75} />
            </g>
            <circle cx={bx} cy={by} r={14} fill={stopped ? color : '#ffffff'} stroke="#e2e8f0" strokeWidth={3.5} />
            <circle
              cx={bx}
              cy={by}
              r={14}
              fill="none"
              stroke={stopped ? '#0f172a' : color}
              strokeOpacity={stopped ? 0.35 : 1}
              strokeWidth={3.5}
              pathLength={100}
              strokeDasharray={`${Math.min(1, load) * 100} 100`}
              transform={`rotate(-90 ${bx} ${by})`}
            />
            <text
              x={bx}
              y={by}
              className="map-bus-id"
              textAnchor="middle"
              dominantBaseline="central"
              fill={stopped ? '#ffffff' : color}
            >
              {bus.id}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
