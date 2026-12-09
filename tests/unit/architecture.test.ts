import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guardrails for the simulation engine boundary (see engineering/ARCHITECTURE.md).
 * These checks do not test behaviour; they keep src/simulation pure, framework-free,
 * and deterministic so both strategies can be replayed from the same seed.
 */

const SIM_DIR = join(process.cwd(), 'src', 'simulation')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

const FORBIDDEN: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /from\s+['"](react|react-dom|recharts)(\/[^'"]*)?['"]/, reason: 'UI framework import' },
  { pattern: /from\s+['"]\.\.\/(components|hooks)(\/[^'"]*)?['"]/, reason: 'import from the UI layer' },
  { pattern: /\.tsx$/, reason: 'JSX file inside the engine' },
  { pattern: /\bMath\.random\s*\(/, reason: 'unseeded randomness (use the seeded RNG)' },
  { pattern: /\b(Date\.now|performance\.now)\s*\(/, reason: 'wall-clock time (use simulation time)' },
  { pattern: /\b(window|document|localStorage)\./, reason: 'browser global' },
]

describe('simulation engine boundary', () => {
  it('src/simulation exists', () => {
    expect(existsSync(SIM_DIR)).toBe(true)
  })

  it('contains no UI, DOM, wall-clock, or unseeded-random dependencies', () => {
    const violations: string[] = []
    for (const file of sourceFiles(SIM_DIR)) {
      const text = readFileSync(file, 'utf8')
      for (const { pattern, reason } of FORBIDDEN) {
        if (pattern.test(file) || pattern.test(text)) {
          violations.push(`${relative(process.cwd(), file)}: ${reason}`)
        }
      }
    }
    expect(violations).toEqual([])
  })
})
