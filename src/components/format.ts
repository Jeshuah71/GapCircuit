/** Display formatting helpers (presentation only). */

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return [hh, mm, ss].map((n) => String(n).padStart(2, '0')).join(':')
}

export function formatMeters(m: number): string {
  return `${Math.round(m).toLocaleString('en-US')} m`
}

export function metersPerSecondToKmh(v: number): number {
  return v * 3.6
}

export const BUS_COLORS = [
  '#f97316', '#e11d48', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4',
  '#ec4899', '#84cc16', '#ef4444', '#14b8a6', '#a855f7', '#ca8a04',
] as const

export function busColor(busId: number): string {
  return BUS_COLORS[(busId - 1 + BUS_COLORS.length) % BUS_COLORS.length]
}
