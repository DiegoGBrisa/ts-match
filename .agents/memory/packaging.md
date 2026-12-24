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
