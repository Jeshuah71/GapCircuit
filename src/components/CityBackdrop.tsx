import { MAP_HEIGHT, MAP_WIDTH } from './routeGeometry'

const BLOCK_W = 70
const BLOCK_H = 52
const STREET = 16
const PARK = { x: 330, y: 245, w: 340, h: 140 }

function overlapsPark(x: number, y: number): boolean {
  return (
    x + BLOCK_W > PARK.x - 8 &&
    x < PARK.x + PARK.w + 8 &&
    y + BLOCK_H > PARK.y - 8 &&
    y < PARK.y + PARK.h + 8
  )
}

const blocks: Array<{ x: number; y: number; tone: number }> = []
for (let y = 14; y < MAP_HEIGHT - 80; y += BLOCK_H + STREET) {
  for (let x = 14; x < MAP_WIDTH; x += BLOCK_W + STREET) {
    if (!overlapsPark(x, y)) blocks.push({ x, y, tone: (x * 7 + y * 13) % 3 })
  }
}

const TONES = ['#e8edf3', '#e3e9f0', '#edf1f5'] as const

const DISTRICTS = [
  { x: 40, y: 50, text: 'OLD TOWN', anchor: 'start' },
  { x: 960, y: 50, text: 'HARBOR DISTRICT', anchor: 'end' },
  { x: 40, y: 545, text: 'WESTGATE', anchor: 'start' },
  { x: 960, y: 545, text: 'UNIVERSITY HEIGHTS', anchor: 'end' },
] as const

/** Static, decorative fictional city. Contains no simulation data. */
export function CityBackdrop() {
  return (
    <g aria-hidden="true">
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="#f6f8fb" />
      {blocks.map((b) => (
        <rect
          key={`${b.x}-${b.y}`}
          x={b.x}
          y={b.y}
          width={BLOCK_W}
          height={BLOCK_H}
          rx={6}
          fill={TONES[b.tone]}
        />
      ))}
      <rect x={PARK.x} y={PARK.y} width={PARK.w} height={PARK.h} rx={28} fill="#dcefe2" />
      {[
        [380, 285, 14], [420, 340, 10], [610, 290, 12], [640, 345, 9], [470, 300, 8], [560, 350, 11],
      ].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#bfe1c9" />
      ))}
      <text x={500} y={320} className="map-park-label" textAnchor="middle">
        Meridian Park
      </text>
      <path
        d="M0 585 C 180 560, 330 620, 520 592 S 840 566, 1000 588 V 640 H 0 Z"
        fill="#d6e7f7"
      />
      <path
        d="M0 585 C 180 560, 330 620, 520 592 S 840 566, 1000 588"
        fill="none"
        stroke="#c3dbf2"
        strokeWidth={2}
      />
      <text x={500} y={622} className="map-water-label" textAnchor="middle">
        Meridian River
      </text>
      {DISTRICTS.map((d) => (
        <text key={d.text} x={d.x} y={d.y} className="map-district" textAnchor={d.anchor}>
          {d.text}
        </text>
      ))}
    </g>
  )
}
