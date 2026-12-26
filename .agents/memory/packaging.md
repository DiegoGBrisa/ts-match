# Packaging

Bundle size and package-shape facts. Load it before changing exports, subpaths, module-level code, `benchmarks/bundle-budgets.json`, or when comparing ts-match's size with ts-pattern.

## Bundle size against ts-pattern

Measured minified and tree-shaken with `Bun.build`, gzip, when the bundle budgets were set up (ts-match 1.8.0, ts-pattern 5.9.0):

| Import                 | ts-match | ts-pattern |
| ---------------------- | -------- | ---------- |
| `{ match }`            | 8.0 KB   | 1.8 KB     |
| Everything in the root | 13.2 KB  | 2.8 KB     |

ts-match is about four times bigger for `match` alone. ADR 0004 freezes the current sizes as budgets that only go down, and asks for an investigation of what makes up `match`'s 8 KB before a size target is set, because size and dispatch speed may trade against each other. `bun run bench:bundle` prints the current numbers.

`{ assertMatching }` costs about 2.4 kB gzip more than `{ isMatching }`, likely the error formatting.

## Named `p*` helpers tree-shake

A single named helper bundles to its own code: 130-290 B minified for most, `pCollect` about 410 B and `pMap` about 860 B for their argument checks (`bun run bench:bundle`, rows `{ pString }` and so on). `{ P }` still pulls in every helper. Two things keep it so in `src/patterns/`:

- Every module-level call is marked `/* @__PURE__ */`: the `P` object's `Object.freeze` and each helper constant (`primitive('string')`, `temporal('Instant')`, `kindPattern('nan')`). Without it the bundler keeps the call, and `P` keeps every helper it references.
- Pure calls take literal arguments only. `freezePattern({ [PATTERN_TOKEN]: 'nan' })` stays in every bundle even when marked pure: Bun cannot prove the computed key is side-effect free (rolldown, checked by hand for #52, behaves the same). Use `kindPattern(...)` or another wrapper that takes the literal.

`freezePattern` is `Object.freeze` itself, typed to keep the pattern type, so bundles carry no wrapper function.

Gzip and brotli budgets are exact, so a few bytes of extra code can push a compressed row over budget even when minified size drops: an added wrapper compresses worse than repeated inline literals. Check every row with `bench:bundle:check`, the `require()` row included, before choosing between equivalent forms. Two forms in `src/patterns/` exist only for those bytes: `pSet` builds one object with a ternary `mode` instead of two returns, and `P.any` points at `pWildcard` instead of its alias `pAny`. Reverting either pushes a compressed row over budget.
