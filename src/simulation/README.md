# src/simulation — simulation engine

Pure TypeScript. No React, no DOM, no wall-clock time, no `Math.random()`.
All randomness flows from seeded RNG streams so runs are reproducible.

- Human-written: domain models, `createRandom`, `generatePassengers`,
  `initializeBuses`, `moveBus`, `initializeSimulation`/`stepSimulation` skeleton.
- Agent-written under explicit authorization (T-002): traffic, inputs,
  validation, selectors, passenger lifecycle and stop servicing inside
  `stepSimulation`, and the `holding.ts` interface.
- **Human-owned next:** the headway-based holding algorithm in `holding.ts`.

Event ordering, inputs, and the holding contract are documented in
`engineering/ARCHITECTURE.md` ("Simulation model").

Enforced by `tests/unit/architecture.test.ts`.
