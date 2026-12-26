import type { TsMatchTypeError } from './pattern-diagnostics.js'

/**
 * Sentinel for the `TExpected` parameter of a builder with no `.returnType<...>()`, so the
 * types can tell it apart from `.returnType<unknown>()`. It is a type only, with no runtime value.
 * Exported so a consumer's declaration emit can name an exported builder (TS2527); do not use it.
 */
export declare const UnsetReturnType: unique symbol

/** Type of the {@link UnsetReturnType} sentinel, the default `TExpected` of every builder. */
export type UnsetReturnType = typeof UnsetReturnType

export type IsUnsetReturnType<TExpected> = 0 extends 1 & TExpected
  ? false
  : [TExpected] extends [UnsetReturnType]
    ? [UnsetReturnType] extends [TExpected]
      ? true
      : false
    : false

export type ReturnTypeBound<TExpected> = IsUnsetReturnType<TExpected> extends true ? unknown : TExpected

export type PromiseReturnTypeBound<TExpected> =
  IsUnsetReturnType<TExpected> extends true ? unknown : TExpected | PromiseLike<TExpected>

export type ExpectedBranchReturn<TExpected, TResult> = IsUnsetReturnType<TExpected> extends true ? TResult : TExpected

export type ExpectedPromiseBranchReturn<TExpected, TResult> =
  IsUnsetReturnType<TExpected> extends true ? TResult : TExpected | PromiseLike<TExpected>

export type NextBranchOutput<TOutput, TExpected, TResult> =
  IsUnsetReturnType<TExpected> extends true ? TOutput | TResult : TOutput | TExpected

export type TerminalBranchOutput<TOutput, TExpected> =
  IsUnsetReturnType<TExpected> extends true ? TOutput : TOutput | TExpected

export type ReturnTypeCompatibilityArgument<TOutput, TResult> = [TOutput] extends [TResult]
  ? unknown
  : TsMatchTypeError<
      'ts-match: returnType<T>() is incompatible with earlier branch return types. Call .returnType<T>() before adding branches or widen T to include earlier outputs.',
      { readonly previousOutput: TOutput; readonly expected: TResult }
    >

/**
 * Compile-time diagnostic gate that rejects extra object-map keys.
 *
 * @typeParam TActual - User-supplied object map.
 * @typeParam TAllowedKeys - Keys allowed for the selected tag union.
 * @see https://github.com/OpenWaggle/ts-match#object-map-case-mistakes
 */
export type NoExtraKeys<TActual, TAllowedKeys extends PropertyKey> =
  Exclude<keyof TActual, TAllowedKeys> extends infer TExtra
    ? [TExtra] extends [never]
      ? unknown
      : {
          readonly [K in Extract<TExtra, PropertyKey>]: TsMatchTypeError<
            'ts-match: object-map case contains an extra key that is not a possible tag. Remove the key, fix the matchBy path, or use tuple-entry cases when object keys are not enough.',
            { readonly key: K; readonly expected: TAllowedKeys }
          >
        }
    : unknown

/**
 * Result object returned by promise matcher safe terminals.
 *
 * The object is intentionally mutable and uses `ok` as the discriminant so
 * callers get straightforward control-flow narrowing without annotations.
 *
 * @typeParam T - Successful resolved output value.
 * @see https://github.com/OpenWaggle/ts-match#matchpromise
 */
export type MatchPromiseResult<T> = { ok: true; value: T } | { ok: false; error: unknown }

/**
 * Recursively unwraps promise-like return types from promise match handlers.
 *
 * @typeParam T - Handler return type to unwrap.
 * @see https://github.com/OpenWaggle/ts-match#matchpromise
 */
export type AwaitedReturn<T> = T extends PromiseLike<infer TResult> ? AwaitedReturn<TResult> : T
