/**
 * Discriminant/path dispatch subpath (`@openwaggle/ts-match/match-by`).
 *
 * Use `matchBy(value, 'type')` for exhaustive discriminated-union dispatch,
 * `matchBy.handler<T>()('type')` for compiled O(1) hot-path dispatchers, and
 * `matchBy.promise(source, path)` for promise-backed inputs.
 * Full guide: `node_modules/@openwaggle/ts-match/skills/ts-match/references/match-by.md`.
 *
 * @packageDocumentation
 */
export {}
import { SyncMatchByHandlerBuilderImpl } from './handler.js'
import { PromiseMatchByBuilderImpl } from './promise.js'
import { SyncMatchByBuilderImpl } from './sync.js'
import type { SyncMatchByHandlerBuilder } from './handler-builder.js'
import type { PromiseMatchByBuilder } from './promise-builder.js'
import type { SyncMatchByBuilder } from './sync-builder.js'
import type { MatchByPath, MatchByPathArgument, MatchPromiseResult, PropertyPath } from '../types/index.js'

/**
 * Curried path selector returned by `matchBy.handler<TValue>()`.
 */
export interface MatchByHandlerFactory<TValue> {
  <const TPath extends MatchByPath<TValue>>(
    path: TPath & MatchByPathArgument<TValue, TPath>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TValue, never>
  <const TPath extends PropertyPath>(
    path: TPath & MatchByPathArgument<TValue, TPath>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TValue, never>
}

/**
 * Starts a synchronous discriminant matcher for `value` along `path`.
 *
 * Handlers receive the full narrowed input value. Supports direct keys, nested
 * dot paths, and tuple paths for symbol or dotted keys.
 *
 * @see https://github.com/OpenWaggle/ts-match#matchby
 */
function matchBySync<const TValue, const TPath extends MatchByPath<TValue>>(
  value: TValue,
  path: TPath & MatchByPathArgument<TValue, TPath>,
): SyncMatchByBuilder<TValue, TPath, TValue, never>
function matchBySync<const TValue, const TPath extends PropertyPath>(
  value: TValue,
  path: TPath & MatchByPathArgument<TValue, TPath>,
): SyncMatchByBuilder<TValue, TPath, TValue, never>
function matchBySync(value: unknown, path: PropertyPath): unknown {
  return new SyncMatchByBuilderImpl(value, path)
}

/**
 * Starts a promise-aware discriminant matcher for a value, promise, or thenable.
 *
 * Paths, tags, case maps, and handlers all infer from `Awaited<TInput>`.
 *
 * @see https://github.com/OpenWaggle/ts-match#matchbypromise
 */
function matchByPromise<const TInput, const TPath extends MatchByPath<Awaited<TInput>>>(
  value: TInput,
  path: TPath & MatchByPathArgument<Awaited<TInput>, TPath>,
): PromiseMatchByBuilder<TInput, TPath, Awaited<TInput>, never>
function matchByPromise<const TInput, const TPath extends PropertyPath>(
  value: TInput,
  path: TPath & MatchByPathArgument<Awaited<TInput>, TPath>,
): PromiseMatchByBuilder<TInput, TPath, Awaited<TInput>, never>
function matchByPromise(value: unknown, path: PropertyPath): unknown {
  return new PromiseMatchByBuilderImpl(value, path, [])
}

function createMatchByHandlerForPath(path: PropertyPath): unknown {
  return new SyncMatchByHandlerBuilderImpl(path, [])
}

/**
 * Starts a reusable compiled discriminant matcher builder for `TValue`.
 *
 * Call `matchBy.handler<Action>()('type')`, attach `.with(...)` or `.cases({...})`,
 * and receive a reusable `(value: Action) => Output` function with full
 * contextual handler inference and zero per-call builder allocation.
 */
function matchByHandler<TValue>(): MatchByHandlerFactory<TValue>
function matchByHandler(): unknown {
  return createMatchByHandlerForPath
}

const matchByValue = Object.assign(matchBySync, {
  promise: matchByPromise,
  handler: matchByHandler,
})

export { matchByValue as matchBy }
export type MatchByFunction = typeof matchByValue
export type { MatchByPath, MatchPromiseResult }
export type { MatchByBuilder } from './types.js'
export type { PromiseMatchByBuilder } from './promise-builder.js'
export type { SyncMatchByBuilder } from './sync-builder.js'
export type { SyncMatchByHandlerBuilder } from './handler-builder.js'
