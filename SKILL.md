---
name: ts-match
description: This skill should be used when an agent is writing or reviewing TypeScript code that uses ts-match (published as @diegogbrisa/ts-match) for pattern matching, exhaustive discriminated-union handling, compiled reusable matchers, promise-aware branching, runtime validation, grouped cases, pattern helpers, or boundary assertions.
---

# ts-match usage skill

## What the library is for

`ts-match` is a TypeScript-first pattern matching library with strong handler inference, exhaustive handling of closed unions, compiled reusable matchers, promise-aware terminals, runtime validation helpers with mismatch-path diagnostics, grouped discriminant cases, and zero runtime dependencies. Install and import it as `@diegogbrisa/ts-match`.

Use `ts-match` when code benefits from:

- exhaustive closed-union handling without hand-rolled `assertNever` helpers;
- narrowed handler parameters without casts;
- structural object/tuple/array/record/map/set matching and pattern composition;
- compiled reusable matcher functions for hot loops, `.map(...)`, and event listeners;
- reusable runtime validators and throwing boundary assertions with exact mismatch paths;
- promise-backed inputs with one normalized terminal promise;
- discriminant/path dispatch through `matchBy`.

Keep simple `if` conditions when a normal condition is clearer.

## Quick decision guide (reach for the right API first)

| Scenario                                                                                  | Preferred API                                                                 |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Closed discriminated union switched on one key or nested path                             | `matchBy(value, 'type').with(...).exhaustive()`                               |
| Reusable / hot-path / `.map(...)` discriminant dispatcher (with full inference)           | `matchBy.handler<Action>()('type').cases({...})` or `.with(...).exhaustive()` |
| Structural, tuple, array, record, Map/Set, or capture (`P.select` / `P.collect`) matching | `match(value).with(...).exhaustive()` or `.otherwise(...)`                    |
| Reusable / hot-path / `.map(...)` structural matcher (with full inference)                | `match.handler<Event>().with(...).exhaustive()`                               |
| Enforce one output type at every branch (reducers, UI renderers)                          | Chain `.returnType<State>()` right after `match(...)` or `matchBy(...)`       |
| Discriminant dispatch that needs an extra runtime condition on some values                | `matchBy(value, 'type').when(predicate, handler)`                             |
| Composing two or more reusable patterns that must all match one value                     | `P.intersection(patternA, patternB)` / `pIntersection(...)`                   |
| Input itself is a `Promise<T>` or `T \| PromiseLike<T>`                                   | `match.promise(source)` / `matchBy.promise(source, path)`                     |
| Promise-backed input where failures should be `{ ok, value \| error }` values             | `.safeExhaustive()` or `.safeOtherwise(fallback)` on promise builders         |
| Non-throwing runtime guard or `.filter(...)` predicate                                    | `isMatching(pattern)` / `isMatching(pattern, value)`                          |
| Throwing boundary validation with failing path & reason                                   | `assertMatching(pattern, value)` (throws `PatternMismatchError`)              |

## Primary public APIs

- `match(value)` — synchronous structural/value pattern matching.
- `match.promise(valueOrPromise)` — promise-aware structural/value matching. Resolves values, promises, thenables, and `PromiseLike` inputs internally; handlers receive `Awaited<TInput>`.
- `match.handler<TValue>()` — compiles a reusable `(value: TValue) => Output` matcher function once with full contextual inference and zero per-call builder allocation.
- `matchBy(value, path)` — synchronous discriminant/path matching. Handlers receive the full narrowed input value.
- `matchBy.promise(valueOrPromise, path)` — promise-aware discriminant/path matching. Paths, tags, maps, groups, and handlers infer from `Awaited<TInput>`.
- `matchBy.handler<TValue>()(path)` — compiles a reusable `(value: TValue) => Output` discriminant dispatcher once (O(1) tag lookup when tag-only) with full contextual inference and zero per-call allocation.
- `.returnType<TExpected>()` — available on `match`, `match.promise`, `match.handler`, `matchBy`, `matchBy.promise`, and `matchBy.handler` to constrain all subsequent branches and surface mistyped returns directly at the offending branch.
- `P` — namespace of reusable pattern helpers.
- Named `p*` helpers — focused named exports equivalent to `P.*` helpers.
- `group(...)` — reusable grouped `matchBy` case entry helper.
- `isMatching(pattern, value)` / `isMatching(pattern)(value)` — runtime type guards (curried form pre-analyzes frozen `P.*` patterns).
- `assertMatching(pattern, value)` — boundary assertion that throws `PatternMismatchError` with `mismatchPath`, `reason`, and readable `P.*`/collection previews.
- `NonExhaustiveMatchError`, `PatternMismatchError` — public error classes.
- `MatchPromiseResult<T>` — safe promise terminal result: `{ ok: true; value: T } | { ok: false; error: unknown }`.

## Hard rules for agents

- Import only public APIs from `@diegogbrisa/ts-match` or documented package subpaths.
- Never import from `src`, `dist`, or internal files in user code.
- Do not invent helpers. Use only APIs listed here or in the README.
- Prefer chained `.with(...).exhaustive()` for closed unions in normal application code.
- For hot loops, callbacks, or `.map(...)` transforms, prefer `matchBy.handler<T>()(path)` or `match.handler<T>()` instead of manually hoisting object case maps with `Extract<...>` annotations.
- Chain `.returnType<Expected>()` when every branch must return a specific domain type (e.g., reducer `State` or API response DTO) so mistakes error at the branch instead of the function return.
- Use variadic `.with(pattern1, pattern2, handler)` or `.with(tag1, tag2, handler)` as the default way to share one handler across a small number of equivalent patterns/tags.
- Do not convert an otherwise simple `.with(...)` chain to `.cases((group) => [...])` just because one branch has shared tags.
- Use `.otherwise(...)` only when fallback behavior is intentional.
- Use `match.promise(...)` or `matchBy.promise(...)` primarily when the matched input itself is promise-backed or may be promise-backed. Promise builders resolve the input internally; handlers receive `Awaited<TInput>`.
- Do not choose promise builders merely because branch handlers are async. If the input is already resolved, use plain `match(...)` or `matchBy(...)`; awaiting the terminal result is fine when handlers return promises.
- Do not use unsafe TypeScript casts. Do not add const assertions to inline ts-match arrays just to make inference work.
- Do not use broad `any` in examples or generated code.
- Keep examples real and inference-first: no fake `const input: unknown = ...`, no direct `JSON.parse(...)` typed as trusted data, no assertion-style endings, and no return/result annotations unless they are genuinely needed.
- Do not add wrapper functions just to prove an API; use a small app case where the function would naturally exist.
- Do not use `switch` in generated examples unless explicitly writing a short before/after comparison requested by the user.
- Avoid inline object-map `.cases({...})` in hot loops. Prefer `matchBy.handler<T>()(path).cases({...})` or chained `.with(...).exhaustive()`.
- When TypeScript reports a `ts-match:` diagnostic, read that payload first and fix the modeled issue. Do not silence it with casts, `any`, or a rewrite to `switch`.

## Valid imports

Root import for normal usage:

```ts
import { assertMatching, group, isMatching, match, matchBy, P } from '@diegogbrisa/ts-match'
import type {
  InferPattern,
  IntersectionPattern,
  MatchByPath,
  MatchedValue,
  MatchPromiseResult,
  TemporalInstantValue,
} from '@diegogbrisa/ts-match'
```

Focused subpaths:

```ts
import { match } from '@diegogbrisa/ts-match/match'
import { matchBy } from '@diegogbrisa/ts-match/match-by'
import { P, pCollect, pIntersection, pRegex, pString } from '@diegogbrisa/ts-match/patterns'
import { isMatching, assertMatching } from '@diegogbrisa/ts-match/assertions'
import { NonExhaustiveMatchError, PatternMismatchError } from '@diegogbrisa/ts-match/errors'
import { group } from '@diegogbrisa/ts-match/group'
```

There is no default export.

The package is ESM-first. CommonJS `require(...)` and no-`type` `tsx` scripts are supported through the package export map for scripts and tooling, but normal TypeScript examples should prefer ESM imports. All published `.d.ts` declarations are module-scoped and do not augment any global TypeScript namespace.

### Focused subpath type exports

Use these only when accepting/forwarding builders or writing library integrations. Most application code should rely on inference.

- `@diegogbrisa/ts-match/match`: `match`, `SyncMatchBuilder`, `PromiseMatchBuilder`, `SyncMatchHandlerBuilder`, `MatchFunction`, `MatchedValue`, `MatchPromiseResult`.
- `@diegogbrisa/ts-match/match-by`: `matchBy`, `SyncMatchByBuilder`, `PromiseMatchByBuilder`, `SyncMatchByHandlerBuilder`, `MatchByHandlerFactory`, `MatchByBuilder`, `MatchByFunction`, `MatchByPath`, `MatchPromiseResult`.
- `@diegogbrisa/ts-match/patterns`: `P` and every public `p*` helper.
- `@diegogbrisa/ts-match/assertions`: `isMatching`, `assertMatching`.
- `@diegogbrisa/ts-match/errors`: `NonExhaustiveMatchError`, `PatternMismatchError`, `preview`, `MatchErrorMetadata`, `PatternMismatchMetadata`.
- `@diegogbrisa/ts-match/group`: `group`.

## Choosing the right matcher

Use `matchBy` when one key/path decides a discriminated union branch:

```ts
const next = matchBy(action, 'type')
  .returnType<State>()
  .with('start', (action) => startState(action.id))
  .with('success', (action) => readyState(action.rows))
  .with('failure', (action) => failedState(action.message))
  .exhaustive()
```

Use `matchBy.handler<Action>()('type')` when you want a reusable function for hot paths, reducers, or `.map(...)` without losing contextual handler inference:

```ts
const auditAction = matchBy
  .handler<CartAction>()('type')
  .cases({
    addItem: (action) => `add:${action.sku}`,
    applyCoupon: (action) => `coupon:${action.code}`,
    clearCart: (action) => `clear:${action.reason}`,
  })

const entries = actions.map(auditAction)
```

Use `match` when matching structure, tuples, arrays, predicates, selections, records, exact objects, intersections, or non-discriminant values:

```ts
const displayName = match(profile)
  .with({ type: 'user', profile: { name: P.select('name', P.string) } }, ({ name }) => name)
  .with({ type: 'team', name: P.select('name', P.string) }, ({ name }) => name)
  .otherwise(() => 'Guest')
```

Use `match.handler<Item>()` to compile a reusable structural matcher once:

```ts
const summarize = match
  .handler<Item>()
  .returnType<string>()
  .with({ type: 'text', body: P.select() }, (body) => body.trim())
  .with({ type: 'count' }, ({ value }) => `#${String(value)}`)
  .exhaustive()

const labels = items.map(summarize)
```

Use promise builders when the input itself may be async. Pass the promise-producing expression directly so the builder resolves it and matches the resolved value:

```ts
const status = await matchBy
  .promise(fetchOrder('order-1'), 'state')
  .with('paid', (order) => ({ type: 'readyToShip', orderId: order.id }))
  .otherwise(() => ({ type: 'needsReview' }))
```

Use plain `match(...)` / `matchBy(...)` when the input is already resolved, even if one or more handlers return promises. Use sync `match(promise)` only if you intentionally want to match the `Promise` object itself.

## `match(value)` use cases

### Literal and structural branches

```ts
const label = match(status)
  .with('ready', () => 'Ready')
  .with(0, () => 'No items')
  .with({ ok: true }, (value) => value.body)
  .otherwise(() => 'Needs attention')
```

Plain literals, object patterns, bare tuple arrays, and every `P.*` helper are valid patterns. Literal equality uses `Object.is`.

### Locking branch return types with `.returnType<T>()`

```ts
const nextState = match(event)
  .returnType<AppState>()
  .with({ type: 'loaded' }, ({ rows }) => ({ status: 'ready', rows }))
  .with({ type: 'failed' }, ({ message }) => ({ status: 'error', message }))
  .exhaustive()
```

Returning the wrong shape in any branch errors directly on that branch handler instead of at the enclosing function return.

### Composing patterns with `P.intersection(...)`

```ts
const hasActor = { actorId: P.string }
const isWriteEvent = { kind: P.union('create', 'update') }

const summary = match(event)
  .with(P.intersection(hasActor, isWriteEvent), (value) => `${value.actorId}:${value.kind}`)
  .otherwise(() => 'read-only')
```

Every constituent pattern must match the same value. Captures (`P.select` / `P.collect`) are committed only when all members succeed.

### Multiple patterns sharing one handler

```ts
const status = match(state)
  .with('idle', 'loading', () => 'pending')
  .with('success', () => 'done')
  .exhaustive()
```

### `.when(predicate, handler)`

Use `.when(...)` for value-level predicates that are easier to express as functions:

```ts
function discountLabel(percent: number) {
  return match(percent)
    .when(
      (value) => value > 0,
      (value) => `${String(value)}% off`,
    )
    .otherwise(() => 'No discount')
}
```

Use `P.when(predicate)` when the predicate should be nested inside another pattern.

### `.otherwise(handler)` and `.exhaustive()`

- Use `.otherwise(...)` for open inputs or intentional fallback behavior; the fallback receives the remaining unmatched value type.
- Use `.exhaustive()` for closed unions; TypeScript rejects it while known cases remain unhandled, and runtime unexpected data throws `NonExhaustiveMatchError`.

### Selections

- No `P.select`: handler receives the matched value.
- One anonymous `P.select()`: handler receives the selected value.
- Named `P.select('name', pattern?)`: handler receives an object of selected values.
- Do not mix anonymous and named selections in one successful pattern.

### Collection captures

Use `P.collect(name, pattern)` inside repeated containers (`P.array`, `P.nonEmptyArray`, `P.record`, `P.nonEmptyRecord`, `P.map`, `P.set`) when the handler should receive many matched values as a named array.

```ts
match(['u1', 42, 'u2']).with(
  P.array(P.union(P.collect('ids', P.string), P.collect('counts', P.number))),
  ({ ids, counts }) => ({ ids, counts }),
)
```

`P.collect(...)` is not a filter—the inner pattern must match; use `P.union(...)` for mixed repeated values. Empty matching containers provide `[]`. Duplicate collection names append and union their element types. Collection captures can mix with named `P.select(...)`, but not anonymous `P.select()`, and collection names cannot collide with named selection names.

### Rendering UI from typed data

```tsx
import { match, P } from '@diegogbrisa/ts-match'

type ProductContent = { type: 'text'; body: string } | { type: 'image'; src: string; alt: string }

type ProductResult =
  | { status: 'loading' }
  | { status: 'success'; product: { title: string; content: ProductContent } }
  | { status: 'error'; error: Error }

function ProductPreview({ result }: { result: ProductResult }) {
  return match(result)
    .with({ status: 'loading' }, () => <p>Loading product…</p>)
    .with({ status: 'error' }, ({ error }) => <p role="alert">{error.message}</p>)
    .with({ status: 'success', product: { content: { type: 'text' } } }, ({ product }) => (
      <article>
        <h2>{product.title}</h2>
        <p>{product.content.body}</p>
      </article>
    ))
    .with(
      { status: 'success', product: { content: { type: 'image', src: P.select('src'), alt: P.select('alt') } } },
      ({ src, alt }) => <img src={src} alt={alt} />,
    )
    .exhaustive()
}
```

React is only an example consumer; do not imply `ts-match` depends on React.

## `match.promise(valueOrPromise)` use cases

Promise builders accept `T | PromiseLike<T>`, resolve the input internally, and pass `Awaited<TInput>` to handlers. Pass the promise-producing expression directly instead of awaiting into a temporary variable first.

- Normal terminals (`.exhaustive()`, `.otherwise(...)`) return `Promise<...>` and reject on input rejection, pattern/predicate throws, handler throws/rejections, or defensive non-exhaustiveness. `.otherwise(...)` is a pattern fallback, not an error handler.
- Safe terminals (`.safeExhaustive()`, `.safeOtherwise(handler)`) exist only on promise builders and resolve to `MatchPromiseResult<T>` (`{ ok: true; value: T } | { ok: false; error: unknown }`).
- `.returnType<TExpected>()` accepts handlers returning either `TExpected` or `PromiseLike<TExpected>`.

## `matchBy(value, path)` use cases

`matchBy` reads a direct key, nested dot path (`'meta.type'`), or tuple path (`['meta', EVENT_KIND]`) and dispatches by exact tag equality. Handlers receive the full narrowed value.

- **`.with(...tags, handler)`**: default shape for normal application code. Evaluates eagerly with short-circuiting and near-case-map throughput. Use variadic `.with('start', 'resume', handler)` to share a handler across tags.
- **`.when(predicate, handler)`**: use when a subset of values needs an extra runtime condition without leaving `matchBy`. Type-guard predicates narrow the remaining union.
- **`.returnType<T>()`**: locks branch handler return types at the branch site.
- **`.cases({...})`**: compact exhaustive object map when tags are finite, non-nullish, and collision-free. Avoid inline `.cases({...})` inside hot loops—use `matchBy.handler<T>()(path).cases({...})` or `.with(...).exhaustive()` instead.
- **`.cases((group) => [...])`**: use when many branches are grouped or need universal tag support (`null`, `undefined`, collisions) with full contextual handler inference. Prefer variadic `group('a', 'b', handler)` for best tag autocomplete.
- **`.cases([...])`**: tuple/grouped entry arrays (`[tag, handler]`, `[[tag1, tag2], handler]`, `group(...)`) for generated or universal tag lists.
- **`.partial(...).otherwise(...)`**: handle a subset of tags before a fallback.

## `matchBy.handler<TValue>()(path)` and `match.handler<TValue>()`

Use `.handler` builders whenever a matcher runs repeatedly (loops, `array.map(...)`, reducers, event listeners):

```ts
const routeAction = matchBy
  .handler<CartAction>()('type')
  .returnType<CartEffect>()
  .with('addItem', (action) => ({ type: 'lineItemAdded', sku: action.sku, quantity: action.quantity }))
  .with('applyCoupon', (action) => ({ type: 'discountApplied', code: action.code }))
  .with('clearCart', (action) => ({ type: 'cartCleared', reason: action.reason }))
  .exhaustive()
```

- Compiles tag-only `matchBy` chains into an O(1) lookup function once at creation time.
- Preserves full path autocomplete, tag autocomplete, exhaustiveness checks, and annotation-free handler inference.
- Eliminates the old tradeoff of manually hoisting object case maps with `Extract<...>` annotations.

## `matchBy.promise(valueOrPromise, path)` use cases

Mirrors `matchBy(...)` while resolving maybe-promise inputs internally. Path, tag, case-map, partial-map, `.when(...)`, `.returnType<T>()`, and grouped-case inference all use `Awaited<TInput>`. Safe terminals `.safeExhaustive()` and `.safeOtherwise(handler)` return `Promise<MatchPromiseResult<T>>`.

## Pattern helpers

`P` namespace helpers (each has a matching named `p*` export):

- Wildcard: `P._` (`pWildcard`), `P.any` (`pAny`)
- Primitives: `P.string`, `P.number`, `P.boolean`, `P.bigint`, `P.symbol`, `P.null`, `P.undefined`
- Numeric & string: `P.nan`, `P.finite`, `P.integer`, `P.regex(regex)`
- Instances & truthiness: `P.date` (valid `Date`), `P.error`, `P.regexp`, `P.nullish`, `P.falsy`, `P.truthy`, `P.instanceOf(Constructor)`
- Temporal (zero-dep, no polyfill): `P.temporal`, `P.temporalInstant`, `P.temporalPlainDate`, `P.temporalPlainTime`, `P.temporalPlainDateTime`, `P.temporalZonedDateTime`, `P.temporalDuration`, `P.temporalPlainYearMonth`, `P.temporalPlainMonthDay`
- Combinators: `P.literal(value)`, `P.union(...patterns)`, `P.intersection(...patterns)`, `P.exclude(pattern)`, `P.optional(pattern)`, `P.exact(pattern)`, `P.when(predicate)`
- Collections: `P.array(pattern)`, `P.nonEmptyArray(pattern)`, `P.tuple([...])`, `P.rest(pattern)`, `P.record(key, value)`, `P.nonEmptyRecord(key, value)`, `P.map(key, value)` / `P.map([k, v], ...)`, `P.set(value)` / `P.set(v1, v2, ...)`
- Captures: `P.select()`, `P.select(name)`, `P.select(name, pattern)`, `P.collect(name, pattern)`

## Runtime guards, assertions, and error diagnostics

- `isMatching(pattern)` / `isMatching(pattern, value)` — type guards; hoist `const guard = isMatching(P.exact(...))` for hot loops (frozen `P.*` patterns skip per-call capture analysis).
- `assertMatching(pattern, value)` — throws `PatternMismatchError` with:
  - `mismatchPath` (e.g. `'$.user.age'`, `'$.items[1]'`)
  - `reason` (e.g. `'expected P.number, received "42"'`, `'missing required property'`, `'unexpected extra property in P.exact(...) pattern'`)
  - readable `valuePreview` and `patternPreview` (formats `P.*` patterns, `Map`, `Set`, `Date`/`Invalid Date`, `RegExp`, `Error`, `NaN`/`Infinity`/`-0`, `undefined`, and true cycles without mislabeling shared references)
  - non-enumerable `value` and `pattern`
- `NonExhaustiveMatchError` — thrown by `.exhaustive()` / exhaustive `.cases(...)`; exposes `matcher`, `path`, `tag`, `valuePreview`, and non-enumerable `value`.

## Instead of X, write Y (agent refactor cheat sheet)

| Avoid                                                                            | Prefer                                                                                       |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Hoisted case map with manual `(v: Extract<A, { type: 'x' }>) => ...` annotations | `matchBy.handler<A>()('type').cases({ x: (v) => ... })`                                      |
| Dropping out of `matchBy` into `match` just to add one extra boolean check       | `matchBy(v, 'type').when(pred, handler).with(...)`                                           |
| Catching mistyped reducer branch returns at the enclosing function signature     | `matchBy(action, 'type').returnType<State>().with(...)`                                      |
| Duplicating shared object fields across multiple patterns                        | `P.intersection(sharedPattern, specificPattern)`                                             |
| `match.promise(resolvedValue)` just because a handler is `async`                 | `await match(resolvedValue).with(..., async () => ...).exhaustive()`                         |
| `const x = await fetchX(); match(x)...` when `x` is only matched                 | `await match.promise(fetchX()).with(...)`                                                    |
| `P.array(P.select('id'))`                                                        | `P.array(P.collect('ids', P.string))`                                                        |
| `matchBy(v, 'type').cases({ ... })` inside a tight loop                          | `matchBy.handler<T>()('type').cases({ ... })` or `matchBy(v, 'type').with(...).exhaustive()` |

## Responding to `ts-match:` diagnostics

1. Read the `ts-match:` message first before TypeScript overload noise.
2. Apply the modeled fix directly (missing tag, impossible branch, invalid path, invalid capture placement).
3. Never silence diagnostics with casts, `any`, or a rewrite to `switch`.

Common fixes:

- `ts-match: match is not exhaustive` / `ts-match: matchBy is not exhaustive` -> add missing `.with(...)` cases, or `.otherwise(...)` if fallback is intentional.
- `ts-match: invalid matchBy path` -> fix path; use tuple paths for symbols or keys containing `.`.
- `ts-match: object-map cases cannot represent null or undefined tags` / key collisions -> use `.with(...)`, `.cases((group) => [...])`, or tuple entries.
- `ts-match: repeated container patterns cannot contain P.select(...)` -> use `P.collect(name, pattern)` inside repeated containers.
- `ts-match: P.exclude(pattern) cannot contain P.select(...)` / `P.collect(...)` -> move captures outside `P.exclude(...)`.
- `ts-match: invalid P.rest(...) usage` -> place `P.rest(...)` only as the final tuple item.

## Validation checklist

1. Confirm every imported symbol is public from `@diegogbrisa/ts-match` or a documented subpath.
2. Confirm closed unions use `.exhaustive()` or exhaustive `.cases(...)`.
3. Confirm reusable / hot-path matchers use `matchBy.handler<T>()(path)` or `match.handler<T>()`, not inline `.cases({...})`.
4. Confirm `.returnType<T>()` is used when branch-local return checking helps prevent subtle reducer/UI bugs.
5. Confirm promise builders are used for promise-backed inputs (not merely async handlers on resolved values).
6. Confirm no unsafe casts, broad `any`, internal imports, or `switch` rewrites were added.
7. If editing this library itself, run `pnpm check`, `pnpm bench:native:check`, `pnpm pack:check`, and `pnpm test`.
