/**
 * Structural pattern matching subpath (`@openwaggle/ts-match/match`).
 *
 * Use `match(value)` for structural/tuple/capture matching, `match.handler<T>()` for reusable
 * hot-path matchers, and `match.promise(source)` when the input itself may be promise-backed.
 * Full guide: `node_modules/@openwaggle/ts-match/skills/ts-match/SKILL.md`.
 *
 * @packageDocumentation
 */
export {}
import { createPromiseMatchBuilder, createSyncMatchBuilder, createSyncMatchHandlerBuilder } from './runtime.js'
import type { SyncMatchHandlerBuilder } from './handler-builder.js'
import type { PromiseMatchBuilder } from './promise-builder.js'
import type { SyncMatchBuilder } from './sync-builder.js'
import type { MatchPromiseResult, MatchedValue } from '../types/index.js'

/**
 * Callable entry point for structural pattern matching.
 *
 * Call `match(value)` for synchronous matching, `match.promise(valueOrPromise)`
 * when the source may be promise-backed or the terminal result should be a
 * promise, or `match.handler<TValue>()` to compile a reusable matcher function
 * once for hot paths and callbacks.
 *
 * @see https://github.com/OpenWaggle/ts-match#match
 * @see https://github.com/OpenWaggle/ts-match#matchpromise
 */
export interface MatchFunction {
  /**
   * Starts a synchronous fluent match chain for a value.
   *
   * @param value - Runtime value to match while preserving its TypeScript type.
   * @returns A synchronous match builder.
   */
  <const TValue>(value: TValue): SyncMatchBuilder<TValue, TValue, never>

  /**
   * Starts a promise-aware fluent match chain for a value, promise, or thenable.
   *
   * Handlers receive `Awaited<TInput>`, terminals return promises, and safe
   * terminals are available only on promise builders.
   *
   * @param value - Runtime value, promise, thenable, or maybe-promise source.
   * @returns A promise-aware match builder.
   */
  promise<const TInput>(value: TInput): PromiseMatchBuilder<TInput, Awaited<TInput>, never>

  /**
   * Starts a reusable matcher builder whose terminal returns a compiled `(value: TValue) => TOutput` function.
   *
   * Use this when the same matcher runs across many items (for example in
   * `items.map(...)`, event listeners, or hot loops) and you want zero per-call
   * builder allocation without giving up contextual handler inference.
   *
   * @typeParam TValue - Input value type accepted by the compiled matcher function.
   * @returns A reusable match handler builder.
   */
  handler<TValue>(): SyncMatchHandlerBuilder<TValue, TValue, never>
}

/**
 * Starts a fluent pattern match for a value.
 *
 * Use structural patterns and `P.*` helpers to narrow handler inputs without
 * casts. Call `match.promise(...)` for promise-backed sources and
 * `match.handler<T>()` for reusable compiled matchers.
 *
 * @example
 * ```ts
 * const label = match(event)
 *   .with({ type: 'ready' }, () => 'Ready')
 *   .with({ type: 'failed' }, ({ message }) => message)
 *   .exhaustive()
 * ```
 * @see https://github.com/OpenWaggle/ts-match#match
 * @see https://github.com/OpenWaggle/ts-match#matchpromise
 */
export const match: MatchFunction = Object.assign(
  <const TValue>(value: TValue): SyncMatchBuilder<TValue, TValue, never> => createSyncMatchBuilder(value),
  {
    promise: <const TInput>(value: TInput): PromiseMatchBuilder<TInput, Awaited<TInput>, never> =>
      createPromiseMatchBuilder(value),
    handler: <TValue>(): SyncMatchHandlerBuilder<TValue, TValue, never> => createSyncMatchHandlerBuilder<TValue>(),
  },
)

/** Advanced helper types re-exported from the `match` subpath. */
export type { PromiseMatchBuilder } from './promise-builder.js'
export type { SyncMatchBuilder } from './sync-builder.js'
export type { SyncMatchHandlerBuilder } from './handler-builder.js'
export type { MatchedValue, MatchPromiseResult }
