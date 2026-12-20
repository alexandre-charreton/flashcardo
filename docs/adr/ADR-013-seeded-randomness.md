# ADR-013 — Seeded randomness and property-style tests without a new dependency

Status: accepted (2026-12-20, Phase 3) · Requirements: R27, R45, R48, R50 (every random choice)

## Context
The engine picks formats, readings, distractors, draws and orders at random. Domain code may not call `Math.random`
(CLAUDE.md); tests must be repeatable; the architecture asks for property tests over many random cases.

## Decision
- `src/domain/random.ts` provides `seededRng(seed)` (mulberry32: 32-bit state, fast, well-known) and the helpers
  `randomInt`, `pickOne`, `shuffle` (Fisher–Yates on a copy) and `weightedSample` (without replacement: draw by weight,
  remove, repeat). Every random function takes an `Rng`.
- The app (Phase 4) injects an `Rng` built on `crypto.getRandomValues` from `src/app`.
- Property-style tests loop over a fixed list of seeds (e.g. 200) and check invariants; a failure prints its seed. No
  property-testing library is added (no new dependency, no ADR for one).

## Consequences
- Every random behaviour is reproducible from a seed in tests.
- Statistical checks (e.g. the 3:1 weight of R45) use many draws from one seed and a tolerance, which is deterministic.
