import type {
  BuiltInPattern,
  HandlerInput,
  MatchPatternArgument,
  MatchPatternSuggestion,
  NonExhaustiveMatchArgument,
  RemainingAfterPattern,
  RemainingAfterPatterns,
} from '../types/index.js'

type NoInferValue<T> = [T][T extends unknown ? 0 : never]

type MatchPatternArgs<TValue, TPatterns extends readonly unknown[]> = {
  readonly [K in keyof TPatterns]: TPatterns[K] & MatchPatternArgument<TValue, TPatterns[K]>
}

type SuggestedPattern<TPattern> = TPattern extends BuiltInPattern ? never : TPattern

type SuggestedPatternArgs<TPatterns extends readonly unknown[]> = {
  readonly [K in keyof TPatterns]: SuggestedPattern<TPatterns[K]>
}

type NextOutput<TOutput, TExpected, TResult> = [unknown] extends [TExpected] ? TOutput | TResult : TExpected
type TerminalOutput<TOutput, TExpected> = [unknown] extends [TExpected] ? TOutput : TExpected

/**
 * Reusable synchronous matcher builder returned by `match.handler<TValue>()`.
 *
 * Terminal methods (`.exhaustive()` and `.otherwise(...)`) compile the branch
 * chain once and return a reusable `(value: TValue) => TOutput` function with
 * full contextual handler inference and zero per-call builder allocation.
 */
export interface SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TExpected = unknown> {
  /**
   * Constrains all subsequent branch handlers and the compiled function return type to `TResult`.
   */
  returnType<TResult>(): SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TResult>

  /** Adds one structural pattern branch to the compiled matcher. */
  with<const TPattern extends MatchPatternSuggestion<TRemaining>, const TResult extends TExpected>(
    pattern: SuggestedPattern<TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => TResult,
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds one validated structural pattern branch, including `P.*` helpers. */
  with<const TPattern, const TResult extends TExpected>(
    pattern: TPattern & MatchPatternArgument<TRemaining, TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => TResult,
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several alternative patterns sharing one handler. */
  with<
    const TPatterns extends readonly [
      MatchPatternSuggestion<TRemaining>,
      MatchPatternSuggestion<TRemaining>,
      ...MatchPatternSuggestion<TRemaining>[],
    ],
    const TResult extends TExpected,
  >(
    ...args: [
      ...patterns: SuggestedPatternArgs<TPatterns>,
      handler: (value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>) => TResult,
    ]
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several validated structural patterns sharing one handler. */
  with<const TPatterns extends readonly [unknown, unknown, ...unknown[]], const TResult extends TExpected>(
    ...args: [
      ...patterns: MatchPatternArgs<TRemaining, TPatterns>,
      handler: (value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>) => TResult,
    ]
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch to the compiled matcher. */
  when<TGuarded extends TRemaining, const TResult extends TExpected>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => TResult,
  ): SyncMatchHandlerBuilder<TValue, Exclude<TRemaining, TGuarded>, NextOutput<TOutput, TExpected, TResult>, TExpected>

  /** Adds a boolean predicate branch to the compiled matcher. */
  when<const TResult extends TExpected>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => TResult,
  ): SyncMatchHandlerBuilder<TValue, TRemaining, NextOutput<TOutput, TExpected, TResult>, TExpected>

  /**
   * Compiles the matcher with an explicit fallback into a reusable function.
   */
  otherwise<const TResult extends TExpected>(
    handler: (value: TRemaining) => TResult,
  ): (value: TValue) => NextOutput<TOutput, TExpected, TResult>

  /**
   * Compiles an exhaustive matcher into a reusable function.
   */
  exhaustive(
    this: SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchArgument<TRemaining, 'match.handler'>,
  ): (value: TValue) => TerminalOutput<TOutput, TExpected>
}
