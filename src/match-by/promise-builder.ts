import type {
  AwaitedReturn,
  DiagnosticArgs,
  Discriminant,
  ExhaustiveEntriesArgument,
  ExpectedPromiseBranchReturn,
  ExtractByPath,
  GroupEntry,
  MatchByTagsArgument,
  MatchPromiseResult,
  NextBranchOutput,
  NoExtraKeys,
  NonExhaustiveMatchByArgument,
  ObjectCaseKeys,
  ObjectCaseMapArgument,
  ObjectCaseMapSupportArgument,
  PartialEntriesArgument,
  PathValue,
  PromiseReturnTypeBound,
  PropertyPath,
  RemainingByPath,
  ReturnTypeCompatibilityArgument,
  TerminalBranchOutput,
  UnsetReturnType,
} from '../types/index.js'
import type {
  AnyCaseHandler,
  AnyTupleCaseList,
  CaseBuilder,
  CompletionTupleCaseList,
  DiagnosticTupleEntryArguments,
  DiagnosticTupleEntryTag,
  EntryReturn,
  EntryTags,
  GuardOverlapsRemainingArgument,
  GuardedRemaining,
  NoInferGuard,
  PathTagTuple,
  PromiseCaseMapBound,
  RemainingAfterMap,
  StaticGroupedTupleEntry,
  TupleEntryArgument,
  TupleEntryArguments,
  TupleEntryListTags,
  TupleEntryTag,
} from './types.js'

/**
 * Fluent promise-aware discriminant matcher returned by `matchBy.promise(valueOrPromise, path)`.
 *
 * Resolves maybe-promise inputs internally, infers paths and tags from
 * `Awaited<TInput>`, and normalizes terminal outputs to promises.
 *
 * @see https://github.com/OpenWaggle/ts-match#matchbypromise
 */
export interface PromiseMatchByBuilder<
  TInput,
  TPath extends PropertyPath,
  TRemaining,
  TOutput,
  TExpected = UnsetReturnType,
> {
  /** Constrains all subsequent branch handlers and resolved terminal outputs to `TResult`. */
  returnType<TResult>(
    this: PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected> &
      ReturnTypeCompatibilityArgument<AwaitedReturn<TOutput>, TResult>,
  ): PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TResult>

  /** Matches one or more discriminant tags on the resolved value. */
  with<const TTags extends PathTagTuple<TRemaining, TPath>, const TResult = never>(
    ...args: [
      ...tags: TTags,
      handler: (
        value: ExtractByPath<TRemaining, TPath, TTags[number]>,
      ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
    ]
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, TTags[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Diagnostic fallback overload for invalid or impossible tags. */
  with<const TTags extends readonly [Discriminant, ...Discriminant[]], const TResult = never>(
    ...args: [
      ...tags: MatchByTagsArgument<TRemaining, TPath, TTags, Awaited<TInput>>,
      handler: (
        value: ExtractByPath<TRemaining, TPath, TTags[number]>,
      ) => ExpectedPromiseBranchReturn<TExpected, TResult>,
    ]
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, TTags[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch evaluated against the resolved remaining value. */
  when<TGuarded extends TRemaining, const TResult = never>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /**
   * Adds a type-guard branch for a guard written against the original union
   * whose guarded type is not a subtype of the remaining union, because an
   * earlier `.with(...)` narrowed a member. Members the guard fully covers are
   * removed; the handler receives each remaining member intersected with the
   * guarded type. Guards that are not about the original union (for example
   * `(value: unknown) => value is object`) use the boolean overload instead.
   */
  when<TGuarded extends Awaited<TInput>, const TResult = never>(
    predicate: ((value: TRemaining | NoInferGuard<TGuarded>) => value is TGuarded) &
      GuardOverlapsRemainingArgument<TRemaining, TGuarded>,
    handler: (value: GuardedRemaining<TRemaining, TGuarded>) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch evaluated against the resolved remaining value. */
  when<const TResult = never>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): PromiseMatchByBuilder<TInput, TPath, TRemaining, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /** Exhaustively handles remaining tags on the resolved value and returns a promise. */
  cases<
    const THandlers extends Partial<PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>,
  >(
    handlers: PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapSupportArgument<PathValue<TRemaining, TPath>> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): Promise<
    AwaitedReturn<NextBranchOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>>
  >

  cases<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath, TExpected, true>,
    ) => TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 = never,
    const TRest extends AnyTupleCaseList<TRemaining, TPath, PromiseReturnTypeBound<TExpected>> = readonly [],
  >(
    entries: readonly [
      StaticGroupedTupleEntry<TRemaining, TPath, TTags, ExpectedPromiseBranchReturn<TExpected, R0>>,
      ...TRest,
    ] &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>>>

  cases<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 = never>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, ExpectedPromiseBranchReturn<TExpected, R0>>],
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>
    >
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, R0>>>

  cases<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>>,
  >(
    entries: TEntries & TupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>>,
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>
    >
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<
      TRemaining,
      TPath,
      TTagEntries,
      PromiseReturnTypeBound<TExpected>
    >,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>> &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<const TEntries extends AnyTupleCaseList<TRemaining, TPath, PromiseReturnTypeBound<TExpected>>>(
    entries: TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<
    const THandlers extends Partial<PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>,
  >(
    handlers: PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapArgument<PathValue<TRemaining, TPath>, THandlers> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): never

  /** Handles a subset of tags on the resolved value before `.otherwise(...)` or `.safeOtherwise(...)`. */
  partial<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath, TExpected, true>,
    ) => TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, EntryTags<TEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    TTags = PathValue<TRemaining, TPath>,
    THandlers extends Partial<PromiseCaseMapBound<TRemaining, TPath, TTags, TExpected>> = Partial<
      PromiseCaseMapBound<TRemaining, TPath, TTags, TExpected>
    >,
  >(
    handlers: THandlers & NoExtraKeys<THandlers, ObjectCaseKeys<TTags>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingAfterMap<TRemaining, TPath, TTags, keyof THandlers>,
    NextBranchOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>,
    TExpected
  >

  partial<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 = never>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, ExpectedPromiseBranchReturn<TExpected, R0>>] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<readonly [T0]>>,
    NextBranchOutput<TOutput, TExpected, R0>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>>,
  >(
    entries: TEntries &
      TupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<
      TRemaining,
      TPath,
      TTagEntries,
      PromiseReturnTypeBound<TExpected>
    >,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, PromiseReturnTypeBound<TExpected>> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<const TEntries extends AnyTupleCaseList<TRemaining, TPath, PromiseReturnTypeBound<TExpected>>>(
    entries: TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    RemainingByPath<TRemaining, TPath, EntryTags<TEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial(
    entries: CompletionTupleCaseList<TRemaining, TPath, PromiseReturnTypeBound<TExpected>>,
  ): PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected>

  /** Finishes the promise matcher with an explicit fallback handler. */
  otherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): Promise<AwaitedReturn<NextBranchOutput<TOutput, TExpected, TResult>>>

  /** Safe fallback terminal resolving to `{ ok: true, value } | { ok: false, error }`. */
  safeOtherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedPromiseBranchReturn<TExpected, TResult>,
  ): Promise<MatchPromiseResult<AwaitedReturn<NextBranchOutput<TOutput, TExpected, TResult>>>>

  /** Finishes the promise matcher and requires every possible tag to be handled. */
  exhaustive(
    this: PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): Promise<AwaitedReturn<TerminalBranchOutput<TOutput, TExpected>>>

  /** Safe exhaustive terminal resolving to `{ ok: true, value } | { ok: false, error }`. */
  safeExhaustive(
    this: PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): Promise<MatchPromiseResult<AwaitedReturn<TerminalBranchOutput<TOutput, TExpected>>>>
}
