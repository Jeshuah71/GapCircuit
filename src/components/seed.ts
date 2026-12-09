import { MAX_SEED, MIN_SEED } from '../simulation/validation'

export type SeedParse = { ok: true; seed: number } | { ok: false; error: string }

/**
 * Parses seed text typed by the user. Accepts only plain decimal digits
 * (surrounding whitespace ignored) within the RNG's supported seed range;
 * rejects empty input, signs, decimals, exponents and out-of-range values
 * rather than rounding or wrapping them. Pure.
 */
export function parseSeed(text: string): SeedParse {
  const trimmed = text.trim()
  if (trimmed === '') return { ok: false, error: 'Enter a seed.' }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: `Use a whole number from ${MIN_SEED} to ${MAX_SEED.toLocaleString('en-US')} (digits only).` }
  }
  const seed = Number(trimmed)
  if (seed > MAX_SEED) return { ok: false, error: `Seed must be at most ${MAX_SEED.toLocaleString('en-US')}.` }
  return { ok: true, seed }
}
