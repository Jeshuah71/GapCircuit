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
| `holding.ts` | agent interface, **human algorithm** (reference fix approved) | `HoldingPolicy` contract, `headwayHolding` (corrected), `headwayHoldingV1` (original, evaluation only). |
| `metrics.ts` | agent (authorized in T-003) | Waits, headway statistics, bunching, holding costs, strategy comparison. |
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
   - For every bus not yet at `t1`, compute its **next event time**: for a
     moving bus, the earlier of arrival at its next stop (distance / (speed ×
     traffic factor of the current segment in the current traffic window)) and
     the end of that traffic window (`trafficWindowAt`); for a stopped bus, the
     absolute end of its stationary phase (`stopEventTime`). Capped at `t1`.
   - Process the bus with the **earliest** event. Ties: stopped buses in the
     order they reached their stop, then lower bus index.
     - **Moving, reaches stop at `te`** → position snaps to the stop (movement via
       `moveBus`), `stopArrivalTime = te`, then *service*:
       1. Release every scheduled passenger with `arrivalTime ≤ te` into its
          origin queue (schedule order ⇒ FIFO).
       2. **Alight** all riders whose destination is this stop (delivered).
       3. **Board** from the head of the queue up to free capacity; each boarder
          adds `te − arrivalTime` to `totalWaitingTime`. Anyone left is counted
          in `totalDeniedBoardings`.
       4. Dwell = `deadTime + alighted × alightingTime + boarded × boardingTime`
          if anyone alighted or boarded, else 0.
       5. Dwell > 0 → status `boarding` until `te + dwell`; else decide now.
     - **Moving, reaches a traffic-window boundary first** → `moveBus` to the
       boundary; the next piece uses the new window's factor. So the
       trajectory does not depend on the step size (FIX-003).
     - **Moving, does not reach a stop or boundary by `t1`** → `moveBus` to `t1`.
     - **Stationary, advancing to `min(stopEventTime, t1)`** → the elapsed
       interval is charged as it passes: `holding` adds to holding time and
       (× riders on board) passenger-weighted holding; `waiting` adds to
       queued time; `boarding` adds to neither (FIX-002).
     - **Boarding ends** → *departure decision*.
     - **Holding or waiting ends** → *leave or queue*.
   - **Concurrent service:** nothing stops several buses from arriving at and
     serving the same stop at the same time (no berth limit; each boards from
     the shared FIFO queue in event order). Only *departure order* is enforced.
   - *Departure decision* (exactly once per visit): `hold = policy(context)`.
     Non-finite → `RangeError`; negative → 0. `hold > 0` → status `holding`
     until `te + hold`, `holdCount += 1`, `totalCommittedHoldingTime += hold`;
     otherwise *leave or queue*.
   - *Leave or queue*: if a bus that reached this stop earlier is still there,
     status `waiting` until its projected departure (buses leave a stop in
     arrival order: no overtaking at stops, for both strategies). Otherwise
     depart: record `lastDepartures[stop]`, add the headway sample, status
     `moving`, `nextStopIndex = stop + 1`.
3. Release arrivals with `arrivalTime ≤ t1`.
4. Build the new state (unchanged stop objects keep their identity).

### Projected departures

`projectDeparture(bus)` for a bus stopped at a stop:

- `holding` / `waiting`: `max(stopEventTime, projectDeparture(leader))`
- `boarding`: `max(ready + policy(context at ready), projectDeparture(leader))`
  with `ready = stopEventTime` (end of dwell)

where `leader` is the bus that reached the same stop directly before it. The
recursion only follows strictly earlier arrivals, so it cannot cycle, and its
depth is bounded by the number of buses at the stop.

**Decisions vs. evaluations.** Each stop visit has exactly **one committed
decision**: the call made when the bus is ready (end of dwell, or on arrival
with no dwell). Only that call creates a hold event, increments `holdCount`,
adds to committed holding, and sets the bus to `holding`. While projecting a
leader that is still boarding, the engine may also **evaluate** the policy for
that leader in advance, possibly several times. Those calls only produce a
number for the projection: they change no state and are not decisions.

**Accuracy is scoped to the shipped policies and model assumptions.**
Projection is exact when the policy gives the same answer in advance as at the
real decision, under these assumptions:

- dwell is fixed at arrival (riders arriving during dwell do not board);
- stationary phases are stored as absolute times;
- buses leave a stop in arrival order;
- the policy is pure and reads only inputs that cannot change before the
  decision: `time` (set to the ready time), `targetHeadway`, `stopIndex`, and
  the `leader`'s projected departure.

`noHolding` and `headwayHolding` meet these conditions. Tests check this over
the whole evaluation grid: no queued bus ever found its leader still at the
stop.

`headwayHoldingV1` (kept only for the evaluation) reads `previousDeparture`,
which can change between the projection and the real decision. For it the
projection is an estimate. On the evaluation grid it was early 77 times and
never late. When it is early, the queued follower finds its leader still there
and queues again, so departure order and elapsed queue accounting stay
correct. A policy reading the stop's queue or the bus's load would likewise
get estimates. Boarding during dwell, stochastic dwell, or overtaking would
also break exactness.

### External input contract (FIX-006)

`validateExternalInputs` is read-only and rejects (never re-sorts):

- arrival times that are negative or non-finite;
- passengers not ordered by `arrivalTime` and then strictly by `id` for equal
  times (the order `generatePassengers` emits);
- duplicate ids, unknown stops, origin = destination, and malformed traffic.

Re-sorting would need a copy, which would break the guarantee that both
strategies share one inputs object. Arrivals are released into queues in
exactly this order, so FIFO boarding of simultaneous arrivals is by id and is
deterministic.

### Holding integration point

```ts
type HoldingContext = {
  time: number
  bus: Readonly<Bus>
  stop: Readonly<BusStop>; stopIndex: number
  previousDeparture: StopDeparture | null                 // RECORDED: last departure from this stop
  leader: { busId: number; projectedDeparture: number } | null  // PROJECTED: bus ahead still at this stop
  targetHeadway: number                                   // routeLength / busSpeed / busCount
  routeLength: number
  config: Readonly<SimulationConfig>
}
type HoldingPolicy = (context: HoldingContext) => number  // seconds; ≤ 0 = no hold
```

`headwayReference(context)` returns the leader's projected departure when a
leader exists, else the recorded departure. `headwayHolding` (human rule,
reference corrected): at stop 0 only,
`hold = min(0.5·T, max(0, 0.8·T − (time − reference)))`, bounded to `[0, 0.5·T]`
even when the headway is negative. `headwayHoldingV1` keeps the original
recorded-only reference for the evaluation.

### Metrics (`metrics.ts`)

| Metric | Definition | Empty sample |
| --- | --- | --- |
| Average boarding wait | Σ(board time − arrival) / boarded, over **boarded** passengers | `null` |
| Elapsed wait of waiting | mean (now − arrival) over passengers **still at stops** | `null` |
| Waiting / on board / delivered | counts from state | 0 |
| Headway | time between consecutive departures (incl. pass-throughs) at the same stop; Welford per stop, merged for all stops | `null` |
| Headway SD / CV | population SD; CV = SD / mean | `null` if < 2 samples or mean 0 |
| Bunching | headway < 0.25 × scheduled headway; rate = bunched / samples | rate `null` |
| Holding time | deliberate policy holding **elapsed** by `currentTime`; a hold in progress counts only up to now, nothing after the end of the run | 0 |
| Committed holding | Σ decided hold durations, including any part not yet elapsed or cut off by the end of the run; always ≥ holding time. Reported separately and labelled "committed" | 0 |
| Average committed hold | committed holding / hold decisions | `null` |
| Passenger-weighted holding | Σ elapsed holding × riders on board during it (constant over a hold: nobody boards or alights while holding); in-vehicle delay only | 0 |
| Queued time | **elapsed** time buses waited behind another bus at a stop; never counted as holding | 0 |

`compareMetric(baseline, optimized, direction)` gives difference, relative
change (null if the baseline is 0), and a verdict; `cost` metrics are never
"better" when they increase.

### UI notes

- `SegmentedRadio` renders native `<input type="radio">` groups, styled as
  segments, for playback speed and the strategy detail switch. The browser
  provides radio semantics, a single Tab stop, and arrow-key selection
  (FIX-005).
- Recharts is imported only by `ComparisonChartGrid.tsx`.
  `ComparisonCharts.tsx` is a memoised shell that shows the empty state and
  loads the grid with `React.lazy` (prefetched after the first history
  sample). Because `history` keeps its identity between samples, the charts
  re-render once per simulated minute, not every animation frame (FIX-007).

### Comparison (UI)

`src/hooks/comparison.ts` builds both strategies from **one**
`generateExternalInputs` result and the same config (only `strategy`
differs), steps them in lockstep, and samples history every simulated minute.
The seed is edited in `ParameterPanel` (`components/seed.ts` parses it: digits
only, 0 … 2^32 − 1, the domain `createRandom` actually distinguishes because it
reduces with `>>> 0`; `validation.ts` enforces the same range in the engine).
Typing only edits a draft. **Apply seed** (or Enter) with a valid, different
seed calls `updateConfig({ seed })`, which rebuilds both strategies from t = 0
on one freshly generated `ExternalInputs`.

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
