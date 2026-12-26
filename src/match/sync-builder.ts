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
 * Fluent synchronous matcher returned by `match(value)`.
 *
 * Add branches with `.with(...)` and `.when(...)`, optionally lock the branch
 * return type with `.returnType<T>()`, then finish with `.exhaustive()` for
 * closed unions or `.otherwise(...)` for an explicit fallback.
 */
export interface SyncMatchBuilder<TValue, TRemaining, TOutput, TExpected = UnsetReturnType> {
  /**
   * Constrains all subsequent branch handlers and the terminal result to `TResult`.
   *
   * Any earlier branch outputs must already be assignable to `TResult`.
   *
   * @typeParam TResult - Expected output type for all branches.
   * @returns The same matcher with its branch return type constrained to `TResult`.
   */
  returnType<TResult>(
    this: SyncMatchBuilder<TValue, TRemaining, TOutput, TExpected> & ReturnTypeCompatibilityArgument<TOutput, TResult>,
  ): SyncMatchBuilder<TValue, TRemaining, TOutput, TResult>

  /**
   * Adds one structural pattern branch.
   *
   * @see https://github.com/OpenWaggle/ts-match#withpattern-handler
   */
  with<const TPattern extends MatchPatternSuggestion<TRemaining>, const TResult = never>(
    pattern: TPattern & SuggestedPattern<TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /**
   * Adds one validated structural pattern branch, including `P.*` helper patterns.
   *
   * @see https://github.com/OpenWaggle/ts-match#patterns
   */
  with<const TPattern, const TResult = never>(
    pattern: TPattern & MatchPatternArgument<TRemaining, TPattern>,
    handler: (value: HandlerInput<TRemaining, NoInferValue<TPattern>>) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchBuilder<
    TValue,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /**
   * Adds several alternative patterns that share one handler.
   *
   * @see https://github.com/OpenWaggle/ts-match#withpattern-handler
   */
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
  ): SyncMatchBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /**
   * Adds several validated structural patterns, including `P.*` helper patterns.
   *
   * @see https://github.com/OpenWaggle/ts-match#patterns
   */
  with<const TPatterns extends readonly [unknown, unknown, ...unknown[]], const TResult = never>(
    ...args: [
      ...patterns: MatchPatternArgs<TRemaining, TPatterns>,
      handler: (
        value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>,
      ) => ExpectedBranchReturn<TExpected, TResult>,
    ]
  ): SyncMatchBuilder<
    TValue,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /**
   * Adds a type-guard predicate branch.
   *
   * @see https://github.com/OpenWaggle/ts-match#whenpredicate-handler
   */
  when<TGuarded extends TRemaining, const TResult = never>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchBuilder<TValue, Exclude<TRemaining, TGuarded>, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /**
   * Adds a boolean predicate branch.
   *
   * @see https://github.com/OpenWaggle/ts-match#whenpredicate-handler
   */
  when<const TResult = never>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchBuilder<TValue, TRemaining, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /**
   * Finishes the match with an explicit fallback handler.
   *
   * @see https://github.com/OpenWaggle/ts-match#otherwisehandler
   */
  otherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): NextBranchOutput<TOutput, TExpected, TResult>

  /**
   * Finishes the match and requires all known cases to be covered.
   *
   * @throws {NonExhaustiveMatchError} When no branch handles the runtime value.
   * @see https://github.com/OpenWaggle/ts-match#exhaustive
   */
  exhaustive(
    this: SyncMatchBuilder<TValue, TRemaining, TOutput, TExpected> & NonExhaustiveMatchArgument<TRemaining, 'match'>,
  ): TerminalBranchOutput<TOutput, TExpected>
}
