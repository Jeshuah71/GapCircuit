import type { SimulationState } from '../simulation/types'
import { CityBackdrop } from './CityBackdrop'
import { busColor } from './format'
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  ROUTE_LAYOUT,
  loopPathD,
  outwardNormal,
  pointOnLoop,
  routePoint,
} from './routeGeometry'

type Props = { state: SimulationState }

const ROUTE_COLOR = '#2457d6'
const ROUTE_D = loopPathD(ROUTE_LAYOUT)
const ARROW_FRACTIONS = [0.11, 0.36, 0.61, 0.86]
const LABEL_OFFSET = 26
const LABEL_H = 26

/** Draws the route, stops, and buses exactly where the engine state says they are. */
export function RouteMap({ state }: Props) {
  const { route, buses } = state

  return (
    <svg
      className="route-map"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={`${route.name}: ${route.stops.length} stops, ${buses.length} buses`}
    >
      <CityBackdrop />

      <path d={ROUTE_D} fill="none" stroke="#ffffff" strokeWidth={20} strokeLinejoin="round" />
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

      {route.stops.map((stop, index) => {
        const p = routePoint(ROUTE_LAYOUT, stop.position, route.length)
        const n = outwardNormal(p.heading)
        const label = stop.name
        const w = label.length * 7.4 + 38
        const cx = p.x + n.x * (LABEL_OFFSET + w / 2)
        const cy = p.y + n.y * (LABEL_OFFSET + LABEL_H / 2)
        return (
          <g key={stop.id} data-testid="stop-marker" data-stop-id={stop.id}>
            <circle cx={p.x} cy={p.y} r={10} fill="#ffffff" stroke={ROUTE_COLOR} strokeWidth={3.5} />
            <text x={p.x} y={p.y} className="map-stop-number" textAnchor="middle" dominantBaseline="central">
              {index + 1}
            </text>
            <g className="map-stop-label">
              <rect x={cx - w / 2} y={cy - LABEL_H / 2} width={w} height={LABEL_H} rx={LABEL_H / 2} />
              <text x={cx - w / 2 + 12} y={cy} dominantBaseline="central" className="map-stop-index">
                {index + 1}
              </text>
              <text x={cx - w / 2 + 27} y={cy} dominantBaseline="central" className="map-stop-name">
                {label}
              </text>
            </g>
          </g>
        )
      })}

      {buses.map((bus) => {
        const p = routePoint(ROUTE_LAYOUT, bus.position, route.length)
        const n = outwardNormal(p.heading)
        const bx = p.x - n.x * 30
        const by = p.y - n.y * 30
        const color = busColor(bus.id)
        return (
          <g
            key={bus.id}
            data-testid="bus"
            data-bus-id={bus.id}
            data-position={bus.position.toFixed(2)}
            aria-label={`Bus ${bus.id}`}
          >
            <line x1={p.x} y1={p.y} x2={bx} y2={by} stroke={color} strokeWidth={1.5} strokeOpacity={0.6} />
            <g transform={`translate(${p.x} ${p.y}) rotate(${p.heading})`}>
              <rect x={-17} y={-9} width={34} height={18} rx={5} fill={color} stroke="#ffffff" strokeWidth={2.5} />
              <rect x={8} y={-6} width={5} height={12} rx={1.5} fill="#ffffff" fillOpacity={0.75} />
            </g>
            <circle cx={bx} cy={by} r={12} fill="#ffffff" stroke={color} strokeWidth={2.5} />
            <text x={bx} y={by} className="map-bus-id" textAnchor="middle" dominantBaseline="central" fill={color}>
              {bus.id}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
