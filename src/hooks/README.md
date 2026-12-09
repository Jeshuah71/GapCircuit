# src/hooks — React ↔ engine adapters

Hooks that own the animation loop, call into `src/simulation`, and expose
immutable snapshots to components. The only layer that knows about both sides.
