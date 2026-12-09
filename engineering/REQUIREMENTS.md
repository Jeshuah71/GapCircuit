# Requirements

Scope: one-day portfolio project. "Must" items define done.

## Functional

| ID | Priority | Requirement |
| --- | --- | --- |
| F1 | Must | Simulate several buses on a single loop route with multiple stops. |
| F2 | Must | Passengers arrive at stops over time (seeded stochastic process) and queue. |
| F3 | Must | Buses dwell at stops proportional to boarding/alighting, producing bunching under traditional operation. |
| F4 | Must | Two strategies: **traditional** (no control) and **headway-based holding** (hold at control stop(s) to restore target headway). |
| F5 | Must | Both strategies run with identical passenger demand and traffic conditions for a given seed. |
| F6 | Must | SVG visualization of the route, stops, buses, and queue sizes. |
| F7 | Must | Metrics comparing strategies: average passenger wait, headway variability, and a bunching indicator. Charted with Recharts. |
| F8 | Must | Controls: play/pause, reset, seed input. |
| F9 | Should | Adjustable parameters (bus count, demand rate, holding threshold). |
| F10 | Should | Side-by-side or toggle view of the two strategies running in sync. |
| F11 | Could | Playback speed control; shareable seed via URL query string. |

## Non-functional

| ID | Requirement |
| --- | --- |
| N1 | Deterministic: same seed + parameters ⇒ identical results. |
| N2 | Simulation engine independent of React and testable in Node. |
| N3 | Strict TypeScript; `npm run validate` passes. |
| N4 | Fully client-side; no paid services or external APIs. |
| N5 | Smooth animation (target 60 fps) on a typical laptop for default settings. |
| N6 | Deployable as a static site on Netlify. |

## Out of scope

Real GTFS data, multiple routes/transfers, maps/tiles, accounts, persistence, backend.
