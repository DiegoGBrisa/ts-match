import type {
  AwaitedReturn,
  BuiltInPattern,
  ExpectedPromiseBranchReturn,
  HandlerInput,
  MatchPatternArgument,
  MatchPatternSuggestion,
  MatchPromiseResult,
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
 * Fluent promise-aware matcher returned by `match.promise(valueOrPromise)`.
 *
 * The input is resolved only by terminal methods. Handlers receive
 * `Awaited<TInput>`, may return sync or promise-like values, and terminals return
 * one normalized promise. Safe terminals wrap success or failure in
 * `MatchPromiseResult` instead of rejecting.
 */
export interface PromiseMatchBuilder<TInput, TRemaining, TOutput, TExpected = UnsetReturnType> {
  /**
   * Constrains all subsequent branch handlers and the resolved terminal output to `TResult`.
   *
   * Earlier branch outputs (once awaited) must already be assignable to `TResult`.
   *
   * @typeParam TResult - Expected resolved output type for all branches.
   * @returns The same promise builder with constrained branch return types.
   */
  returnType<TResult>(
    this: PromiseMatchBuilder<TInput, TRemaining, TOutput, TExpected> &
      ReturnTypeCompatibilityArgument<AwaitedReturn<TOutput>, TResult>,
  ): PromiseMatchBuilder<TInput, TRemaining, TOutput, TResult>

  /** Adds one structural pattern branch to a promise-aware matcher. */
  with<const TPattern extends MatchPatternSuggestion<TRemaining>, const TResult = never>(
    pattern: TPattern & SuggestedPattern<TPattern>,
    handler: (
      value: HandlerInput<TRemaining, NoInferValue<TPattern>>,
    ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchBuilder<
    TInput,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds one validated structural pattern branch, including `P.*` helper patterns. */
  with<const TPattern, const TResult = never>(
    pattern: TPattern & MatchPatternArgument<TRemaining, TPattern>,
    handler: (
      value: HandlerInput<TRemaining, NoInferValue<TPattern>>,
    ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchBuilder<
    TInput,
    RemainingAfterPattern<TRemaining, TPattern>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several alternative patterns that share one promise-aware handler. */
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
      ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
    ]
  ): PromiseMatchBuilder<
    TInput,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds several validated structural patterns, including `P.*` helper patterns. */
  with<const TPatterns extends readonly [unknown, unknown, ...unknown[]], const TResult = never>(
    ...args: [
      ...patterns: MatchPatternArgs<TRemaining, TPatterns>,
      handler: (
        value: HandlerInput<TRemaining, NoInferValue<TPatterns[number]>>,
      ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
    ]
  ): PromiseMatchBuilder<
    TInput,
    RemainingAfterPatterns<TRemaining, TPatterns[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch to a promise-aware matcher. */
  when<TGuarded extends TRemaining, const TResult = never>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchBuilder<
    TInput,
    Exclude<TRemaining, TGuarded>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch to a promise-aware matcher. */
  when<const TResult = never>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchBuilder<TInput, TRemaining, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /** Finishes the promise match with an explicit fallback handler. */
  otherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, TResult>>>

  /** Safe fallback terminal that resolves to `{ ok: true, value } | { ok: false, error }`. */
  safeOtherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): Promise<MatchPromiseResult<AwaitedReturn<NextBranchOutput<TOutput, TExpected, TResult>>>>

  /** Finishes the promise match and requires all known cases to be covered. */
  exhaustive(
    this: PromiseMatchBuilder<TInput, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchArgument<TRemaining, 'match.promise'>,
  ): Promise<AwaitedReturn<TerminalBranchOutput<TOutput, TExpected>>>

  /** Safe exhaustive terminal resolving to `{ ok: true, value } | { ok: false, error }`. */
  safeExhaustive(
    this: PromiseMatchBuilder<TInput, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchArgument<TRemaining, 'match.promise'>,
  ): Promise<MatchPromiseResult<AwaitedReturn<TerminalBranchOutput<TOutput, TExpected>>>>
}
