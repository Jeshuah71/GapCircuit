import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ParameterPanel } from '../../src/components/ParameterPanel'
import { parseSeed } from '../../src/components/seed'
import { DEFAULT_CONFIG, DEFAULT_ROUTE, PARAM_LIMITS } from '../../src/data/defaultScenario'
import { advanceComparison, createComparison } from '../../src/hooks/comparison'
import { initializeSimulation } from '../../src/simulation/engine'
import { generateExternalInputs } from '../../src/simulation/inputs'
import { MAX_SEED, MIN_SEED, isValidSeed } from '../../src/simulation/validation'

describe('seed domain', () => {
  it('matches the RNG: unsigned 32-bit integers', () => {
    expect(MIN_SEED).toBe(0)
    expect(MAX_SEED).toBe(2 ** 32 - 1)
    for (const ok of [0, 1, 42, MAX_SEED]) expect(isValidSeed(ok)).toBe(true)
    for (const bad of [-1, 2 ** 32, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '42']) expect(isValidSeed(bad)).toBe(false)
  })

  it('is enforced by the engine at both ends of the range', () => {
    expect(() => initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, seed: 0 })).not.toThrow()
    expect(() => initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, seed: MAX_SEED })).not.toThrow()
    expect(() => initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, seed: MAX_SEED + 1 })).toThrow(RangeError)
    expect(() => initializeSimulation(DEFAULT_ROUTE, { ...DEFAULT_CONFIG, seed: -1 })).toThrow(RangeError)
  })
})

describe('parseSeed', () => {
  it.each([
    ['42', 42],
    ['  7 ', 7],
    ['0', 0],
    ['007', 7],
    ['4294967295', MAX_SEED],
  ])('accepts %j', (text, seed) => {
    expect(parseSeed(text)).toEqual({ ok: true, seed })
  })

  it('asks for a value when empty or blank', () => {
    for (const text of ['', '   ']) expect(parseSeed(text)).toEqual({ ok: false, error: 'Enter a seed.' })
  })

  it.each(['-1', '+5', '1.5', '1e3', '0x10', 'abc', '4 2', '∞'])('rejects %j without rounding or wrapping', (text) => {
    const result = parseSeed(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/whole number/)
  })

  it('rejects values above the supported range', () => {
    for (const text of ['4294967296', '99999999999999999999']) {
      const result = parseSeed(text)
      expect(result).toEqual({ ok: false, error: 'Seed must be at most 4,294,967,295.' })
    }
  })
})

describe('seeded comparison', () => {
  const quick = { ...DEFAULT_CONFIG, duration: 900 }

  it('gives both strategies the very same passenger and traffic inputs for a seed', () => {
    for (const seed of [0, 7, 42, MAX_SEED]) {
      const c = createComparison(DEFAULT_ROUTE, { ...quick, seed })
      expect(c.optimized.inputs).toBe(c.baseline.inputs)
      expect(c.baseline.inputs).toEqual(generateExternalInputs(DEFAULT_ROUTE, { ...quick, seed }))
      expect(c.baseline.config.seed).toBe(seed)
      expect(c.optimized.config.seed).toBe(seed)
      expect(c.baseline.currentTime).toBe(0)
      expect(c.optimized.currentTime).toBe(0)
    }
  })

  it('changes demand and traffic when the seed changes', () => {
    const a = createComparison(DEFAULT_ROUTE, { ...quick, seed: 42 })
    const b = createComparison(DEFAULT_ROUTE, { ...quick, seed: 7 })
    expect(b.baseline.inputs.passengers).not.toEqual(a.baseline.inputs.passengers)
    expect(b.baseline.inputs.traffic.factors).not.toEqual(a.baseline.inputs.traffic.factors)
  })

  it('reproduces a run exactly when returning to a previous seed', () => {
    const run = (seed: number) => advanceComparison(createComparison(DEFAULT_ROUTE, { ...quick, seed }), 600)
    const first = run(42)
    run(7) // switching away leaves no trace
    expect(run(42)).toEqual(first)
  })
})

describe('ParameterPanel seed field', () => {
  const html = renderToStaticMarkup(
    createElement(ParameterPanel, {
      config: { ...DEFAULT_CONFIG, seed: 1234 },
      controlStopName: 'Central Station',
      routeLength: DEFAULT_ROUTE.length,
      stopCount: DEFAULT_ROUTE.stops.length,
      limits: PARAM_LIMITS,
      onChange: () => {},
    }),
  )

  it('is an editable, labelled text input showing the applied seed', () => {
    expect(html).toContain('<label class="field-label" for="seed-input">Seed</label>')
    expect(html).toMatch(/<input id="seed-input"[^>]*type="text"[^>]*inputMode="numeric"[^>]*value="1234"/)
    expect(html).not.toMatch(/<input id="seed-input"[^>]*readonly/i)
    expect(html).toContain('aria-invalid="false"')
    expect(html).toContain('aria-describedby="seed-message"')
    expect(html).toContain('<span data-testid="seed">1234</span>')
  })

  it('has an explicit apply button, disabled until a different valid seed is entered', () => {
    expect(html).toMatch(/<button type="submit" class="btn" disabled="">Apply seed<\/button>/)
    expect(html).toMatch(/id="seed-message"[^>]*aria-live="polite"/)
  })
})
