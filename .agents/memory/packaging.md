# Packaging

Bundle size and package-shape facts. Load it before changing exports, subpaths, module-level code, `benchmarks/bundle-budgets.json`, or when comparing ts-match's size with ts-pattern.

## Bundle size against ts-pattern

Measured minified and tree-shaken with `Bun.build`, gzip, when the bundle budgets were set up (ts-match 1.8.0, ts-pattern 5.9.0):

| Import                 | ts-match | ts-pattern |
| ---------------------- | -------- | ---------- |
| `{ match }`            | 8.0 KB   | 1.8 KB     |
| Everything in the root | 13.2 KB  | 2.8 KB     |

ts-match is about four times bigger for `match` alone. ADR 0004 freezes the current sizes as budgets that only go down, and asks for an investigation of what makes up `match`'s 8 KB before a size target is set, because size and dispatch speed may trade against each other. `bun run bench:bundle` prints the current numbers.

## Every `p*` helper pulls in all of `P`

Importing one named helper (`pString`, `pRecord`, …) alone bundles to about 3.7 kB minified, the same as `{ P }`: the helpers are not tree-shakeable from each other yet. `{ assertMatching }` costs about 2.4 kB gzip more than `{ isMatching }`, likely the error formatting.

## Every type an inferred type names is exported

A consumer with `declaration: true` that exports `isMatching(...)`, a `P.*` pattern or an unfinished builder fails with TS2883 (an unexported type alias or interface) or TS2527 (an unexported `unique symbol`) when that type is reachable only through `dist/types/*`. Only names that survive into the printed type matter, not helpers in parameter positions or conditional branches that resolve. Exported for this reason (issue #55): `GuardedValue` (stays deferred while the guard's `TValue` is generic), `UnsetReturnType` (a type-only `declare const` plus its type, the default `TExpected` of every builder), `HomogeneousMapPattern` and `EntryMapPattern` (what `MapPattern` resolves to). Inlining `GuardedValue` does not help: `MatchedValue` partly evaluates and prints internals such as `IsUnsafe`. The root exports are enough for subpath-only consumers too: with `nodenext` or `bundler` resolution tsc finds the root through the package `exports` (checked on TypeScript 6.0.3 and 7.1.2; `node10` ignores `exports` and cannot import the subpaths at all). `pack:check` compiles `type-tests/public-api/declaration-emit.typecheck.ts` (root imports) and `declaration-emit-subpaths.typecheck.ts` (subpath imports only), each in its own program, against the tarball with declaration emit; add a line there for each new public function or builder.
