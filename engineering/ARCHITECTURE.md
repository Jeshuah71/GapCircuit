# Architecture

## Goals

1. Show bus bunching emerging from ordinary operation.
2. Compare traditional operation vs. headway-based holding **fairly**: same
   riders, same traffic, same seed.
3. Run entirely in the browser; reproducible from a seed.

## Layers

```
src/data/         static scenario inputs (routes, stops, presets)
      │
      ▼
src/simulation/   pure TS engine — deterministic, framework-free   ◄── human-owned
      │  immutable snapshots / metrics
      ▼
src/hooks/        React adapters: animation loop, play/pause/seed, state exposure
      │
      ▼
src/components/   SVG route view + Recharts metric charts (presentational)
```

Dependency direction is strictly downward in this diagram. `src/simulation`
imports nothing from the layers below it. A guardrail test
(`tests/unit/architecture.test.ts`) fails the build if the engine imports
React/Recharts/UI layers, touches browser globals, reads wall-clock time, or
calls `Math.random()`.

## Key decisions

| # | Decision | Rationale |
| --- | --- | --- |
| A1 | Engine is plain TypeScript with no React dependency | Testable in Node with Vitest; UI can be replaced without touching logic. |
| A2 | Seeded PRNG is the only source of randomness | Reproducible runs, debuggable bugs, snapshot-testable output. |
| A3 | Exogenous inputs (passenger arrivals, traffic/speed perturbations) are generated **once** from the seed, then fed to both strategies | Guarantees an apples-to-apples comparison; differences are caused only by the control strategy. |
| A4 | Simulation advances on a fixed time step in simulation time, decoupled from frame rate | Same results regardless of device speed or playback speed. |
| A5 | Engine exposes read-only snapshots; UI never mutates engine state | Clear separation; easy to render both strategies side by side. |
| A6 | Strict TypeScript everywhere (`strict: true`) | Catch modelling errors at compile time. |
| A7 | Unit tests in Node (`environment: 'node'`), E2E via Playwright on the built app | No jsdom dependency needed; E2E tests what actually ships. |
| A8 | Static hosting (Netlify), no backend or external APIs | Zero cost, zero secrets, works offline. |

## Determinism contract

- `run(seed, params, strategy)` must be a pure function of its inputs.
- Generating exogenous inputs must not depend on strategy.
- A strategy must not draw from the shared input RNG stream. If a strategy ever
  needs randomness, it gets its own RNG derived from the seed.

## Testing approach

- **Unit (Vitest):** engine invariants — determinism (same seed ⇒ same output),
  input parity across strategies, conservation (passengers generated = boarded +
  still waiting), metric correctness on hand-computed cases.
- **E2E (Playwright):** app boots, controls work, both strategies render.
- **CI:** `npm run validate` then `npm run test:e2e` on every push/PR to `main`.
