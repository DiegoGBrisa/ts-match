import type {
  BuiltInPattern,
  ExpectedBranchReturn,
  HandlerInput,
  MatchPatternArgument,
  MatchPatternSuggestion,
  NextBranchOutput,
  NonExhaustiveMatchArgument,
  RemainingAfterPattern,
  RemainingAfterPatterns,
  ReturnTypeCompatibilityArgument,
  TerminalBranchOutput,
  UnsetReturnType,
} from '../types/index.js'

type NoInferValue<T> = [T][T extends unknown ? 0 : never]

type MatchPatternArgs<TValue, TPatterns extends readonly unknown[]> = {
  readonly [K in keyof TPatterns]: TPatterns[K] & MatchPatternArgument<TValue, TPatterns[K]>
}

/**
 * Keeps `P.*` helpers out of the autocomplete overload. A single pattern is typed
 * `TPattern & SuggestedPattern<TPattern>`: inferred through this conditional alone,
 * `TPattern` loses its const context, so a literal on a wider field (`code: 404` on
 * a `number` field) widens to the field type and the branch looks like it covers
 * the whole member.
 */
type SuggestedPattern<TPattern> = TPattern extends BuiltInPattern ? never : TPattern

type SuggestedPatternArgs<TPatterns extends readonly unknown[]> = {
  readonly [K in keyof TPatterns]: SuggestedPattern<TPatterns[K]>
}

/**
 * Reusable synchronous matcher builder returned by `match.handler<TValue>()`.
 *
 * Terminal methods (`.exhaustive()` and `.otherwise(...)`) compile the branch
 * chain once and return a reusable `(value: TValue) => TOutput` function with
 * full contextual handler inference and no per-call builder allocation.
 */
export interface SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TExpected = UnsetReturnType> {
  /**
   * Constrains all subsequent branch handlers and the compiled function return type to `TResult`.
   *
   * Earlier branch outputs must already be assignable to `TResult`.
   */
  returnType<TResult>(
    this: SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TExpected> &
      ReturnTypeCompatibilityArgument<TOutput, TResult>,
  ): SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TResult>

  /** Adds one structural pattern branch to the compiled matcher. */
  with<const TPattern extends MatchPatternSuggestion<TRemaining>, const TResult = never>(
    pattern: TPattern & SuggestedPattern<TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds one validated structural pattern branch, including `P.*` helpers. */
  with<const TPattern, const TResult = never>(
    pattern: TPattern & MatchPatternArgument<TRemaining, TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several alternative patterns sharing one handler. */
  with<
    const TPatterns extends readonly [
      MatchPatternSuggestion<TRemaining>,
      MatchPatternSuggestion<TRemaining>,
      ...MatchPatternSuggestion<TRemaining>[],
    ],
    const TResult = never,
  >(
    ...args: [
      ...patterns: SuggestedPatternArgs<TPatterns>,
      handler: (
        value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>,
      ) => ExpectedBranchReturn<TExpected, TResult>,
    ]
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several validated structural patterns sharing one handler. */
  with<const TPatterns extends readonly [unknown, unknown, ...unknown[]], const TResult = never>(
    ...args: [
      ...patterns: MatchPatternArgs<TRemaining, TPatterns>,
      handler: (
        value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>,
      ) => ExpectedBranchReturn<TExpected, TResult>,
    ]
  ): SyncMatchHandlerBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch to the compiled matcher. */
  when<TGuarded extends TRemaining, const TResult = never>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchHandlerBuilder<
    TValue,
    Exclude<TRemaining, TGuarded>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch to the compiled matcher. */
  when<const TResult = never>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchHandlerBuilder<TValue, TRemaining, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /** Compiles the matcher with an explicit fallback into a reusable function. */
  otherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, TResult>

  /** Compiles an exhaustive matcher into a reusable function. */
  exhaustive(
    this: SyncMatchHandlerBuilder<TValue, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchArgument<TRemaining, 'match.handler'>,
  ): (value: TValue) => TerminalBranchOutput<TOutput, TExpected>
}
