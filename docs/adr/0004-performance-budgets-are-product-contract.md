# ADR 0004: Performance budgets are part of the product

## Status

Accepted

## Context

ts-match aims to have the fastest types, the smallest practical bundle and the fastest runtime among TypeScript pattern-matching libraries. Before this decision nothing enforced it: `bench:types` printed 6M instantiations for the whole repository without a budget, nothing measured bundle size (`{ match }` was 8.0 KB gzip against ts-pattern's 1.8 KB), runtime budgets were absolute ns/op ceilings with generous headroom, and `typescript` floated on `"latest"` while npm's latest moved to the native 7.x compiler.

## Decision

- **Types.** Consumer scenarios under `benchmarks/types/` compile one at a time against the built `dist/*.d.ts`. Instantiation count is the gated metric (deterministic for a given compiler); types, memory and check time are reported. Budgets live in `benchmarks/type-budgets.json`, one set per compiler major (TypeScript 6 and 7). The same scenarios written with ts-pattern are measured for comparison.
- **TypeScript range.** CI type-checks on the lowest supported version, on 6.0.x and on 7.x. The floor is 6.0.2: every 5.x release (5.4 to 5.9) fails the type tests because handler return literals widen to `string`, so the README's old "5.4+" claim was wrong. 7.x is the main development compiler; editor-DX and diagnostics lanes stay on 6.0 until they move to the 7.x API.
- **Bundle.** `Bun.build` bundles each public export alone, each subpath, common combinations, the whole package and the CommonJS entry, minified and tree-shaken, and records minified, gzip and brotli sizes against `benchmarks/bundle-budgets.json`. `import {} from '@openwaggle/ts-match'` must bundle to 0 bytes. Current sizes are frozen as budgets that only go down; a size target follows an investigation of what makes up `match`'s 8 KB, because size and dispatch speed may trade against each other.
- **Runtime.** Budgets are ratios of ts-match to the handwritten native baseline measured in the same process (median of several runs), gated on the Node 24 lane and reported elsewhere. In every scenario ts-match must not be slower than ts-pattern beyond a 5% noise margin; the scenarios where it is slower sit on an exceptions list that can only shrink, each with a cap and a tracking issue.
- Budgets fail CI. Raising one is a no-cheating `budget` finding that needs a stated reason; a scenario well under its budget prints a hint to lower it.
- `/ready` posts the type, bundle and runtime deltas against `main`, and the reviewer treats a regression above the agreed thresholds as at least P2.

## Consequences

- Every new public type pattern ships with a type scenario and budget, and every runtime hot path change with a benchmark scenario.
- The README's comparison numbers are generated from the deterministic measurements and checked as generated content.
