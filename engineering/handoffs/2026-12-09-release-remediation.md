# Handoff: 2026-12-09 — Release remediation (FIX-001 – FIX-007)

- **Author:** Claude (Claude Code)
- **Task:** T-004
- **Review status:** independently approved by Codex (final re-review, no
  release blockers). Node 24 CI and Netlify deployment are still pending.

## What changed

- **FIX-001 seed input (F8).**
  - `components/seed.ts` (new): `parseSeed`. Accepts digits only. Rejects empty
    input, signs, decimals, exponents and anything above 4,294,967,295; it never
    rounds or wraps.
  - `simulation/validation.ts`: `MIN_SEED`, `MAX_SEED` and `isValidSeed`. The
    engine now rejects seeds outside 0 … 2^32 − 1. Before, any integer was
    accepted and negative or large seeds silently aliased through `>>> 0`.
  - `ParameterPanel.tsx`: labelled text input, `aria-invalid`,
    `aria-describedby` and a polite live message. **Apply seed** submits
    (Enter works too) and is disabled until a valid, different seed is typed.
    Typing alone never restarts. The field is keyed by the applied seed so the
    draft resets after applying.
  - `useComparisonPlayback.ts`: `ConfigPatch` now accepts `seed`. The existing
    restart rebuilds both strategies from one `generateExternalInputs` call.
- **FIX-002 elapsed delay.**
  - `engine.ts`: holding, passenger-weighted holding and queueing are charged
    as each stationary interval elapses, clipped at `t1` and so at `duration`.
    Hold decisions add only to `holdCount` and the new
    `totalCommittedHoldingTime`.
  - `metrics.ts`: `holding.committedTime` and `averageCommittedTime` (renamed
    from `averageTime`, which now means committed ÷ count).
  - Comparison table: new informational row **Committed holding**. Hints now
    say "elapsed".
  - Event log: entries read "holds for X s" / "queues X s", since they record
    decisions.
- **FIX-003 traffic windows.**
  - `traffic.ts`: new `trafficWindowAt`, which returns the window index and its
    end. It is robust to floating-point boundaries. `trafficFactorAt` now
    delegates to it.
  - `engine.ts`: a moving bus's next event is the earlier of reaching its stop
    and reaching the end of its traffic window. Movement is split there. The
    iteration limit grows by the possible window crossings per step.
- **Evaluation.**
  - `scripts/evaluate.eval.ts` adds columns for committed holding and for buses
    holding or queued at the end. Holding and queueing rows are labelled
    "elapsed".
  - Regenerated `EVALUATION.md` and `results.csv`.
- **Docs:** ARCHITECTURE (event ordering, metric table, seed flow), README,
  STATUS, T-004.

## Decisions made

- Committed holding is kept, but only as a separately labelled metric with no
  verdict. Elapsed holding is the cost row.
- Passenger-weighted holding uses the riders on board during the interval.
  Nobody boards or alights while a bus holds, so that count is constant over a
  hold.
- Seed range 0 … 2^32 − 1 is the set `createRandom` actually distinguishes.
  `random.ts` (human) is unchanged.
- No new dependencies.

## Validation

| Command | Result |
| --- | --- |
| `npm run validate` | pass: lint, typecheck, 231 unit tests, build (existing Recharts chunk-size warning) |
| `npm run test:e2e` | pass: 13/13 |
| `npm run evaluate` | 120 runs. 7 end with a bus still holding and 31 with one still queued, matching Codex. Only those runs' holding, passenger-weighted holding and queueing values changed; every other metric in every run is identical. |

New regression tests:

- `metrics.test.ts`: elapsed delay accounting. Covers a run cut off mid-hold,
  live per-second tracking, rider weighting, step-size independence, and
  whole-run identities for seed 18 (ends holding) and seed 12 (ends queued).
- `lifecycle.test.ts`: queue cut off at the end of the run; seed-range
  rejections.
- `traffic.test.ts`: `trafficWindowAt`; the Codex FIX-003 reproduction; step-size
  independence on the tiny loop and on the default scenario (1 s vs 7 s steps).
- `seed.test.ts` (new): seed domain, parser, shared inputs, reproduction after
  switching seeds, panel markup.
- `simulation.spec.ts`: two E2E seed tests (apply/restore, invalid input).

## Continuation: FIX-003 follow-up and FIX-004 – FIX-007

### FIX-003 follow-up: reconciling 40 m vs. 20 m

I checked both with a temporary copy of the engine set up to reproduce the old
movement logic (window end = ∞); the copy was then deleted.

- **Codex's case** (100 m loop, stops 0/50 m, 10 m/s, 4 s step, 2 s windows,
  factors **1.0 then 0.5**): old **40 m**, fixed **30 m** (2 s × 10 + 2 s × 5).
- **My first-round test** used **0.5 then 1.0**: old **20 m**, also against
  30 m. It is the same defect: the factor from the start of the step was
  applied to the whole step. Only the factor order differed.
- **Two-bus overtaking.** Window 0 ×0.1, window 1 ×1. The leader starts 1 m
  past A. The follower dwells 2 s at A and departs at t=2.
  - Old engine: follower 20 m, leader 5 m, so the follower overtook.
  - Fixed: leader 23 m, follower 20 m, and the order still holds after another
    step.
- Both cases are now tests in `tests/unit/traffic.test.ts`.

### FIX-004: documentation accuracy

- README, ARCHITECTURE and `holding.ts`/`engine.ts` comments now say:
  - several buses may serve a stop at once; only departure order is enforced
    (not single-berth);
  - each stop visit gets one committed decision, separate from side-effect-free
    projection evaluations;
  - projection accuracy is scoped (below);
  - the custom input contract (FIX-006).
- Measured projection accuracy with a temporary instrumented engine copy
  (deleted) over the whole grid:

  | Policy | Queued departures | Early projections | Late projections |
  | --- | ---: | ---: | ---: |
  | `noHolding` | 3,644 | 0 | 0 |
  | `headwayHolding` | 2,764 | 0 | 0 |
  | `headwayHoldingV1` | 3,194 | 77 | 0 |

  V1 reads `previousDeparture`, which can change before its decision. An early
  projection only causes a second queue, so it remains safe. Locked in by
  `holding.test.ts` → "departure projection scope", which uses state only.
- `EVALUATION.md` (generated):
  - states that it compares policy functions on the current engine, not
    historical engines;
  - limits claims to the grid;
  - scopes projection accuracy;
  - adds a new table of five-seed means vs. single-run maxima of holding cost.
- README costs: largest five-seed means 2,274 s and 25,013 pax·s; largest
  single runs 2,499 s (10 buses, 3 h, seed 1) and 38,068 pax·s (4 buses, 3 h,
  seed 42). The old "up to ~2,300 s / ~25,000" wording described means as
  per-run maxima.
- Node requirement corrected to 22.13+ (22.x), 24.x, or 26+. This is the
  intersection of Vitest (excludes 25), ESLint and Vite engine ranges. It is
  now also declared in `package.json` `engines`.
- STATUS entries brought up to date (bundle size, seed, README, projection
  wording).

### FIX-005: keyboard accessibility

- New `components/SegmentedRadio.tsx`: native `<input type="radio">` (shared
  `name`) inside segment labels, the input stretched transparently over its
  segment, and focus shown with `:has(:focus-visible)`.
- Used by `PlaybackControls` (`playback-speed`, labelled "Playback speed") and
  `DetailPanel` (`detail-strategy`, "Strategy details").
- The browser now provides one Tab stop per group, arrow-key
  selection (with wrap) and Space.
- Tests:
  - unit: native radios, a single `checked`, no `role="radio"` or
    `aria-checked`;
  - E2E: Tab enters on the checked option, Arrow Left/Right/Up/Down select
    and move focus, wrap-around, the selection drives playback, and Tab leaves
    the group.
- Changed assertions:
  - E2E `aria-checked="true"` → `toBeChecked()`, because native radios expose
    checked state natively;
  - one unit regex now matches the native markup.

### FIX-006: custom passenger input validation

- `validateExternalInputs` is read-only. It rejects negative or non-finite
  arrival times, and equal-time passengers not in strictly increasing id
  order. Input is enforced rather than normalised: re-sorting would need a
  copy and break the one shared inputs object.
- Tests: negative/NaN/∞ rejected and 0 accepted; equal-time out-of-order
  rejected; deep-frozen inputs validate without mutation (the good input is
  kept by identity); equal-time riders board by id and runs are deterministic.

### FIX-007: bundle

- `ComparisonChartGrid.tsx` (new) holds everything that uses Recharts
  (`memo`).
- `ComparisonCharts.tsx` is now a memoised shell: the empty state,
  `React.lazy` with a "Loading charts…" fallback, and a prefetch after the
  first sample.
- `history` keeps its identity between samples, so the charts re-render once
  per simulated minute.
- Tests check that only the grid imports Recharts, that nothing imports the
  grid statically, the memo, history identity, and the fallback.

| Build | JS (min) | JS (gzip) | Warning |
| --- | ---: | ---: | --- |
| Before (Codex) | 688.97 kB | 202.08 kB | yes |
| Before FIX-007 (incl. seed UI) | 691.15 kB | 202.84 kB | yes |
| After: initial `index` | 267.56 kB | 83.98 kB | no |
| After: lazy `ComparisonChartGrid` | 425.83 kB | 120.29 kB | no |

The warning threshold is unchanged.

### Final validation

| Command | Result |
| --- | --- |
| `npm run validate:all` (Node 26.14) | pass: lint, typecheck, **245** unit tests, build without warning, **15/15** E2E |
| `npm run evaluate` ×2 | byte-identical. `EVALUATION.md` sha256 `98a3570b…a0a9`; `results.csv` sha256 `afc603e4…d884` |
| Seeds / fleets | unchanged: 1, 7, 42, 99, 2024 × 4 fleets × 1 h/3 h × 3 policies (120 runs) |
| Node 24 | **not executed locally.** No Node 24 is installed. Fetching one via `npx node@24` was blocked by the session's permission policy, and I did not retry. Static checks: every dependency's `engines` range admits 24; CI and Netlify pin 24; no Node-26-only APIs are used (`node:fs`, `node:path`, `structuredClone` are all in 24). |

Policy parameters unchanged: alpha 0.8, cap 0.5 × T, control stop 0. Nothing
staged, committed or pushed.

## Continuation: FIX-008 chart chunk failure (Codex re-review, final blocker)

Codex re-review verdict: APPROVE WITH CHANGES. Every earlier fix was verified.
One blocker remained: if the lazy `ComparisonChartGrid-*.js` chunk failed to
download, the rejected dynamic import went unhandled by any boundary and React
unmounted the whole tree (`#root` empty).

### Fix

- `components/ChartErrorBoundary.tsx` (new): a class error boundary used only
  in the chart panel. On error it shows `role="alert"` with the heading "Charts
  are unavailable", explains that the simulation, maps and metrics are
  unaffected, and says to reload. It logs the error with `console.error`.
- `ComparisonCharts.tsx`:
  - The boundary wraps only `<Suspense><ChartGrid/></Suspense>`, inside the
    card. The card heading stays, and nothing outside the card is affected.
  - The prefetch is now `loadChartGrid().catch(() => undefined)` instead of
    `void loadChartGrid()`. A failed prefetch can no longer cause an
    unhandled rejection. `React.lazy` makes its own request, and the boundary
    reports that failure.
  - Lazy loading, the memoised shell and the memoised grid are unchanged.
- `App.css`: `.chart-error` styles built from the existing tokens
  (`--warn-text`, `--surface-2`, `--border`, `--text-2`).
- Recovery: no retry button was added (optional). Reset empties `history`,
  which unmounts the boundary and clears the alert. It does **not** guarantee
  a new download attempt, because `React.lazy` caches the rejected import, so
  the next run can show the alert again. To recover the charts, restore
  connectivity and reload the page.

### Regression test

`simulation.spec.ts` → "chart chunk failure". It runs against the production
build and aborts every request matching `ComparisonChartGrid-*.js`, then:

- starts at 60× and waits for `charts-error` (role `alert`, chart-specific
  text). It also checks that no "Loading charts…" is left and that the route
  was actually hit;
- checks that the header, the charts card heading and `Running` status are
  still present;
- runs 120+ more simulated seconds. Both maps still have 8 stops and 6 buses,
  and the bus positions change on both;
- checks that the table's **Passengers delivered** goes up for both
  strategies;
- clicks Pause (shows Paused), Step (+1 s), Resume (shows Running, clock
  advances) and Reset (00:00:00, empty-chart hint);
- asserts that no `pageerror` was raised (no uncaught import or prefetch
  rejection).

Negative check: with the boundary removed from a temporary copy (restored
afterwards), the test fails at `charts-error` not found. It passed 3/3 with
`--repeat-each 3`.

### Validation (FIX-008)

| Command | Result |
| --- | --- |
| `npm run validate:all` (Node 26.14) | pass: lint, typecheck, 245 unit tests, build with no warning, **16/16** E2E |

Bundle: initial `index` 268.27 kB (84.30 kB gzip); lazy chunk 425.83 kB
(120.29 kB gzip). No new dependencies. No simulation, policy, scenario or
evaluation files were touched.

## Open issues

- Run the validation under Node 24 (CI does this on push, or locally with
  `nvm use 24 && npm ci && npm run validate:all`).
- Departure projection is only an estimate for the evaluation-only
  `headwayHoldingV1`. It is safe (the follower queues again), but V1's
  queue/hold timings are not "projection-exact".
- The lazy chart chunk is fetched over the network on first use. If it fails,
  only the chart panel shows an error (FIX-008). There is no retry button.
  Reset clears the alert but does not re-download the chunk (`React.lazy`
  caches the rejection). Reloading the page after connectivity returns
  recovers the charts.
- Shareable seed via URL (F11) is not implemented.

## Next step

Approved by Codex; no release blockers remain. Still pending: human commits,
CI runs on Node 24, then Netlify is connected and deployed.
