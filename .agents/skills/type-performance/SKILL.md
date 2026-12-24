---
name: type-performance
description: Use when changing src/types/, a public generic or overload, or when bench:types:check fails or editor hovers are slow: measure, techniques, budgets.
---

# Type performance

Fast types are part of the product (ADR 0004). A consumer pays for every instantiation ts-match's types cause, on every keystroke in their editor, so a type change is measured like a runtime change: before, after, against a budget.

## Measure

The gated metric is the instantiation count of each consumer scenario under `benchmarks/types/`, compiled one at a time against the built `dist/*.d.ts`. Instantiations are deterministic for a given compiler; check time and memory are reported but noisy.

```bash
bun run build
bun run bench:types
bun run bench:types:check
```

`bench:types` prints every scenario on TypeScript 6 and 7 next to the same scenario written with ts-pattern. `bench:types:check` fails a scenario over its budget in `benchmarks/type-budgets.json` (one set per compiler major, keys `"6"` and `"7"`), and hints when one is far under it.

To look at one file, run the compiler on it from inside the repository, so `@openwaggle/ts-match` resolves to `dist/` through the package's own `exports`:

```bash
bunx tsc --noEmit --strict --module nodenext --skipLibCheck --extendedDiagnostics benchmarks/types/SCENARIO.ts
node_modules/typescript-7/bin/tsc --noEmit --strict --module nodenext --skipLibCheck --extendedDiagnostics benchmarks/types/SCENARIO.ts
```

Replace `SCENARIO` with the scenario's file name. `bunx tsc` is TypeScript 6.0 (the JavaScript compiler); the second line is the native 7.x compiler. Read `Instantiations`, `Types` and `Check time`.

To find which type is expensive, trace it with the 6.0 compiler and analyze the trace:

```bash
bunx tsc --noEmit --strict --module nodenext --skipLibCheck --generateTrace "$TMPDIR/trace" benchmarks/types/SCENARIO.ts
bunx @typescript/analyze-trace "$TMPDIR/trace"
```

`analyze-trace` lists hot spots by file and line, with the types being checked there. Open `$TMPDIR/trace/trace.json` in `chrome://tracing` or Perfetto when you need the timeline. The whole-repository number that `tsc --extendedDiagnostics` prints for `tsconfig.json` is not a budget: it was 6.04M instantiations before scenarios existed and mixes tests, scripts and the source itself (memory: `type-performance`).

## Before you change a type

1. Run `bun run bench:types` on `main` (or before your edit) and keep the output.
2. Find the scenarios that exercise what you change. If none does, write one first: a public type pattern without a scenario is unmeasured.
3. Make the change, rebuild, run `bun run bench:types` again and compare scenario by scenario, on both compilers.
4. A scenario that went up gets a reason in the PR. A budget only goes up with that reason, and no-cheating reports it as `budget`.
5. A scenario that went down a lot: lower its budget in the same change.

Every new public type pattern (a helper in `P`, a builder method, a new overload, a new inference path) ships with a scenario and a budget for each compiler.

## Techniques

Each one names where ts-match uses it or should.

### Tail-recursive conditional types

TypeScript evaluates a conditional type whose recursive call is in tail position (the whole branch is the call) in a loop, up to 1,000 levels, instead of nesting 50. Carry the result in an accumulator parameter instead of wrapping the recursive call.

```ts
// Nested: each level waits for the next, and the limit is about 50 levels.
type ReverseNested<T extends readonly unknown[]> = T extends readonly [infer Head, ...infer Rest]
  ? [...ReverseNested<Rest>, Head]
  : []

// Tail-recursive: the recursive call is the whole branch.
type Reverse<T extends readonly unknown[], Acc extends unknown[] = []> = T extends readonly [infer Head, ...infer Rest]
  ? Reverse<Rest, [Head, ...Acc]>
  : Acc
```

Check tuple patterns, `P.rest(...)` and tuple `matchBy` paths for this when you touch them: each walks a tuple element by element.

### Do not distribute over large unions without need

`T extends unknown ? … : never` with a naked `T` runs the branch once per union member. For a 200-member action union that is 200 evaluations, and a nested distribution multiplies them. Wrap both sides in a tuple when you mean the union as a whole:

```ts
// Distributes: once per member of TTags.
type IsNeverEach<TTags> = TTags extends never ? true : false

// One check for the whole union.
type IsNever<TTags> = [TTags] extends [never] ? true : false
```

`SuggestedMatchByPath` in `src/types/match-by-paths.ts` checks `[Exclude<TTags, undefined>] extends [never]` for this reason. Distribute on purpose only where each member needs its own answer, for example narrowing a union by a pattern.

### Cache with interfaces and named aliases

The checker caches an instantiation by its type alias or interface and its arguments. A big anonymous object type or intersection written inline in a generic is recomputed for every use. Give the shape a name, and prefer `interface` when it is an object type that other types extend:

```ts
// Recomputed in every builder method that mentions it.
type Step<T, R> = { with: (pattern: unknown, handler: (value: T) => R) => Step<T, R> } & { exhaustive: () => R }

// Cached per (T, R).
interface MatchStep<T, R> {
  with: (pattern: unknown, handler: (value: T) => R) => MatchStep<T, R>
  exhaustive: () => R
}
```

Interfaces also show by name in hovers, which keeps `ts-match:` diagnostics readable.

### Bound recursion depth

Recursive path types such as `DotPath` and `TuplePath` in `src/types/match-by-paths.ts` walk every property of every nested object. On a deep or recursive domain type (a tree, a JSON value) they explode or hit "Type instantiation is excessively deep". Give them a depth counter and stop:

```ts
type Prev = [never, 0, 1, 2, 3, 4]

type BoundedDotPath<T, Depth extends number = 5> = [Depth] extends [never]
  ? never
  : T extends object
    ? { [K in Extract<keyof T, string>]: K | `${K}.${BoundedDotPath<T[K], Prev[Depth]>}` }[Extract<keyof T, string>]
    : never
```

Pick the bound from what users write: a `matchBy` path deeper than four or five keys is rare, and a scenario with a recursive type proves the bound holds.

### Cheap `infer`

`infer` inside a conditional is cheap when it reads a position of a type that is already known, and expensive when it forces the checker to infer through overloads or big unions. Constrain the inferred type in place (`infer TChild extends string`) instead of re-checking it in a second conditional, and infer from the narrowest type you have: from the handler's parameter, not from the whole builder.

### Incremental exhaustiveness

Exhaustiveness is cheapest when each `.with(...)` removes its cases from the remaining union once, and `.exhaustive()` only checks that the remainder is `never`. Recomputing "everything handled so far" from the full list of patterns at `.exhaustive()` costs work proportional to the number of branches times the union size. Keep the remaining-cases type parameter on the builder and narrow it per step; keep the diagnostic (`ts-match: match is not exhaustive`) computed only when the remainder is not `never`.

## Checklist for a type change

- [ ] A scenario covers what changed, on TypeScript 6 and 7.
- [ ] `bun run bench:types` before and after, compared per scenario, in the PR.
- [ ] No new distribution over a user's union where a tuple-wrapped check would do.
- [ ] Recursion is tail-recursive or depth-bounded.
- [ ] Repeated shapes are named (alias or interface), not inline.
- [ ] `bun run test:type` and `bun run test:diagnostics` pass, and hovers in `bun run test:editor-dx` still read well.
- [ ] `bun run bench:types:check` passes, or the PR says why a budget went up.
