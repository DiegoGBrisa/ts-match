# Runtime dispatch

Where ts-match's runtime is slower than ts-pattern or than native code, and why. Load it before changing `src/runtime/`, matcher builders, `.cases(...)`, `benchmarks/runtime-*.json`, or the `no-inline-cases-in-loop` ESLint rule.

## Slower than ts-pattern: the exceptions list

`benchmarks/runtime-exceptions.json` (a list that may only shrink: ADR 0004, `no-cheating/only-shrinks`) started with five scenarios, each with a cap: tuple pattern, `match.promise` object pattern, anonymous `P.select`, named selects and `P.collect` on arrays. Selection and collection bookkeeping on the match path is the likely cause of the last three. The tuple entry came from `bench:compare`, which runs on Bun (JavaScriptCore); every Node lane measured 0.26–0.83x, so it was removed after the first CI run. `bench:compare` numbers are not Node numbers. The other four are tracked in #54.

The ratio budgets (`benchmarks/runtime-budgets.json`) are twice the median of the first Node 24 CI run (Linux x64), the larger where the macOS figure was higher. Shared runners are noisy: that run measured discriminant dispatch at 38x native, against 15–20x on the Node 20 and 22 lanes of the same commit. To recalibrate, run `bun run bench:runtime -- --propose` in the Node 24 lane and take the printed JSON.

## Inline `.cases({...})` costs about 160x native

`matchBy(value, path).cases({...})` with the object literal written inline builds the case map, and its lookup structure, on every call. In the native benchmark that scenario ran about 160 times slower than the handwritten baseline, while the same map hoisted out of the loop was close to it (`benchmarks/budgets.json` had 6,500 ns/op against 500 ns/op for the hoisted map). Hence the public `no-inline-cases-in-loop` ESLint rule, which flags inline `.cases({...})` and `.partial({...})` inside loops and array callbacks and points to `matchBy.handler<T>()(path)`. Hot paths in the library itself follow the same rule: build once, call many times.
