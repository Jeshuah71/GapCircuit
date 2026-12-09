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
  needs randomness, it gets its own RNG derived from the seed
  (`deriveSeed(seed, <stream id>)`).
- The step function itself consumes no randomness at all.

## Simulation model (T-002)

### Files in `src/simulation/`

| File | Owner | Role |
| --- | --- | --- |
| `types.ts` | human (extended by agent) | Domain types. Agent added `Bus.nextStopIndex/currentStopIndex`, `DwellConfig`, `TrafficConfig`, `TrafficConditions`, `ExternalInputs`, events, and state counters. |
| `random.ts` | human (+ `deriveSeed` by agent) | Seeded LCG; `deriveSeed(seed, stream)` gives independent streams. |
| `passengers.ts` | human, unchanged | Per-second, per-stop arrival schedule from `createRandom(seed)`. |
| `traffic.ts` | agent | Pre-generated speed factors per (time window, segment) from stream `TRAFFIC_STREAM`. |
| `inputs.ts` | agent | `generateExternalInputs` = passengers + traffic. Ignores strategy. |
| `engine.ts` | human core, agent-extended | `initializeBuses`, `moveBus` (unchanged), `initializeSimulation`, `stepSimulation`. |
| `holding.ts` | agent interface, **human algorithm** | `HoldingPolicy` contract; `headwayHolding` is an intentional stub that throws. |
| `validation.ts` | agent | Config/route/input validation → `RangeError`. |
| `selectors.ts` | agent | Read-only summaries (passenger counts, average wait, current traffic). |

### Exogenous inputs

Generated **once** in `initializeSimulation` (or supplied by the caller):

- **Passengers** — `generatePassengers(route, config)` draws from `createRandom(seed)`.
- **Traffic** — `generateTrafficConditions` draws from
  `createRandom(deriveSeed(seed, TRAFFIC_STREAM))`, exactly two draws per
  (window, segment) cell. Segment *i* runs from stop *i* to stop *i+1*
  (wrapping). A two-state (free/congested) Markov chain per segment gives
  persistent jams; factor ∈ [1 − variability, 1].

Neither depends on strategy, fleet size, speed, capacity, or dwell settings,
and the engine itself draws **no** random numbers. To compare strategies, build
one `ExternalInputs` and pass it to both `initializeSimulation` calls.

### Event ordering within a step

`stepSimulation(state, holdingPolicy?)` advances `[t0, t1]`, where
`t1 = t0 + min(timeStep, duration − t0)` (the human's clamp, unchanged). If that
is ≤ 0 it returns the same state object.

1. Working copies are made; nothing in `state` is mutated.
2. Repeat until every bus has reached `t1`:
   - For every bus not yet at `t1`, compute its **next event time**: arrival at
     its next stop (distance / (speed × traffic factor of the current segment,
     sampled at the bus's current time)) or end of its dwell/hold — capped at `t1`.
   - Process the bus with the **earliest** event (ties → lower bus index):
     - **Moving, reaches stop at `te`** → position snaps to the stop (movement via
       `moveBus`), then *service*:
       1. Release every scheduled passenger with `arrivalTime ≤ te` into its
          origin queue (schedule order ⇒ FIFO).
       2. **Alight** all riders whose destination is this stop (delivered).
       3. **Board** from the head of the queue up to free capacity; each boarder
          adds `te − arrivalTime` to `totalWaitingTime`. Anyone left is counted
          in `totalDeniedBoardings`.
       4. Dwell = `deadTime + alighted × alightingTime + boarded × boardingTime`
          if anyone alighted or boarded, else 0 (bus passes through).
       5. Dwell > 0 → status `boarding`; else go straight to the departure decision.
     - **Moving, does not reach a stop by `t1`** → `moveBus` to `t1`.
     - **Boarding ends at `te`** → departure decision.
     - **Holding ends at `te`** → depart.
   - *Departure decision*: `hold = holdingPolicy(context)`. `hold > 0` → status
     `holding`, `remainingStopTime = hold`. Otherwise depart: record
     `lastDepartures[stop] = {busId, time}`, status `moving`,
     `nextStopIndex = stop + 1`.
3. Release arrivals with `arrivalTime ≤ t1`.
4. Build the new state (unchanged stop objects keep their identity).

Consequences: a stop is serviced once per visit (the bus only looks for its
next stop while `moving`, and `nextStopIndex` advances only on departure);
passengers arriving during dwell or holding wait for the next bus; service
order across buses is chronological even inside one step.

### Holding integration point (for the human's next task)

```ts
type HoldingContext = {
  time: number                         // decision time (s)
  bus: Readonly<Bus>                   // after alighting/boarding
  stop: Readonly<BusStop>; stopIndex: number
  previousDeparture: StopDeparture | null  // last departure from this stop, any bus
  targetHeadway: number                // routeLength / busSpeed / busCount
  routeLength: number
  config: Readonly<SimulationConfig>
}
type HoldingPolicy = (context: HoldingContext) => number  // seconds to hold; ≤ 0 = depart
```

Called once per stop visit at the departure decision (above). Selected by
`holdingPolicyFor(config.strategy)`; tests may inject a policy as the second
argument of `stepSimulation`. The policy must be pure and must not consume the
passenger/traffic random streams.

### Counters (state)

`totalPassengersGenerated` counts passengers that have **appeared** so far (not
the whole schedule; that is `inputs.passengers.length`). Invariants, checked
every step in tests:

- generated = waiting + on board + delivered
- boarded = on board + delivered
- no passenger id appears twice; delivered passengers never reappear

## Testing approach

- **Unit (Vitest):** engine invariants — determinism (same seed ⇒ same output),
  input parity across strategies, conservation (passengers generated = boarded +
  still waiting), metric correctness on hand-computed cases.
- **E2E (Playwright):** app boots, controls work, both strategies render.
- **CI:** `npm run validate` then `npm run test:e2e` on every push/PR to `main`.
