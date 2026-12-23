import type {
  DiagnosticArgs,
  Discriminant,
  ExhaustiveEntriesArgument,
  ExpectedBranchReturn,
  ExtractByPath,
  GroupEntry,
  MatchByTagsArgument,
  NextBranchOutput,
  NoExtraKeys,
  NonExhaustiveMatchByArgument,
  ObjectCaseKeys,
  ObjectCaseMapArgument,
  ObjectCaseMapSupportArgument,
  PartialEntriesArgument,
  PathValue,
  PropertyPath,
  RemainingByPath,
  ReturnTypeBound,
  ReturnTypeCompatibilityArgument,
  TerminalBranchOutput,
  UnsetReturnType,
} from '../types/index.js'
import type {
  AnyCaseHandler,
  AnyTupleCaseList,
  CaseBuilder,
  CaseMapBound,
  CompletionTupleCaseList,
  DiagnosticTupleEntryArguments,
  DiagnosticTupleEntryTag,
  EntryReturn,
  EntryTags,
  GuardOverlapsRemainingArgument,
  GuardedRemaining,
  NoInferGuard,
  PathTagTuple,
  RemainingAfterMap,
  StaticGroupedTupleEntry,
  TupleEntryArgument,
  TupleEntryArguments,
  TupleEntryListTags,
  TupleEntryTag,
} from './types.js'

/**
 * Reusable discriminant matcher builder returned by `matchBy.handler<TValue>()(path)`.
 *
 * Terminal methods (`.cases(...)`, `.exhaustive()`, and `.otherwise(...)`) compile
 * the dispatch table once into a reusable `(value: TValue) => TOutput` function
 * with full contextual handler inference and zero per-call builder allocation.
 */
export interface SyncMatchByHandlerBuilder<
  TValue,
  TPath extends PropertyPath,
  TRemaining,
  TOutput,
  TExpected = UnsetReturnType,
> {
  /** Constrains all subsequent branch handlers and compiled function output to `TResult`. */
  returnType<TResult>(
    this: SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TExpected> &
      ReturnTypeCompatibilityArgument<TOutput, TResult>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TResult>

  /** Matches one or more discriminant tags at the selected path. */
  with<const TTags extends PathTagTuple<TRemaining, TPath>, const TResult = never>(
    ...args: [
      ...tags: TTags,
      handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => ExpectedBranchReturn<TExpected, TResult>,
    ]
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TTags[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  with<const TTags extends readonly [Discriminant, ...Discriminant[]], const TResult = never>(
    ...args: [
      ...tags: MatchByTagsArgument<TRemaining, TPath, TTags, TValue>,
      handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => ExpectedBranchReturn<TExpected, TResult>,
    ]
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TTags[number]>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch to the compiled matcher. */
  when<TGuarded extends TRemaining, const TResult = never>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchByHandlerBuilder<
    TValue,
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
  when<TGuarded extends TValue, const TResult = never>(
    predicate: ((value: TRemaining | NoInferGuard<TGuarded>) => value is TGuarded) &
      GuardOverlapsRemainingArgument<TRemaining, TGuarded>,
    handler: (value: GuardedRemaining<TRemaining, TGuarded>) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextBranchOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch to the compiled matcher. */
  when<const TResult = never>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, NextBranchOutput<TOutput, TExpected, TResult>, TExpected>

  /** Compiles an exhaustive object map, callback group list, or tuple entry array into a reusable function. */
  cases<const THandlers extends Partial<CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>>(
    handlers: CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapSupportArgument<PathValue<TRemaining, TPath>> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): (
    value: TValue,
  ) => NextBranchOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>

  cases<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath, TExpected>,
    ) => TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 = never,
    const TRest extends AnyTupleCaseList<TRemaining, TPath, ReturnTypeBound<TExpected>> = readonly [],
  >(
    entries: readonly [
      StaticGroupedTupleEntry<TRemaining, TPath, TTags, ExpectedBranchReturn<TExpected, R0>>,
      ...TRest,
    ] &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>

  cases<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 = never>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, ExpectedBranchReturn<TExpected, R0>>],
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>
    >
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, R0>

  cases<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>>,
  >(
    entries: TEntries & TupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>>,
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>
    >
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>> &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const TEntries extends AnyTupleCaseList<TRemaining, TPath, ReturnTypeBound<TExpected>>>(
    entries: TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const THandlers extends Partial<CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>>(
    handlers: CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapArgument<PathValue<TRemaining, TPath>, THandlers> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): never

  /** Handles a subset of tags before chaining further branches or `.otherwise(...)`. */
  partial<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath, TExpected>,
    ) => TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, EntryTags<TEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    TTags = PathValue<TRemaining, TPath>,
    THandlers extends Partial<CaseMapBound<TRemaining, TPath, TTags, TExpected>> = Partial<
      CaseMapBound<TRemaining, TPath, TTags, TExpected>
    >,
  >(
    handlers: THandlers & NoExtraKeys<THandlers, ObjectCaseKeys<TTags>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingAfterMap<TRemaining, TPath, TTags, keyof THandlers>,
    NextBranchOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>,
    TExpected
  >

  partial<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 = never>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, ExpectedBranchReturn<TExpected, R0>>] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<readonly [T0]>>,
    NextBranchOutput<TOutput, TExpected, R0>,
    TExpected
  >

  partial<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 = never,
    const TRest extends AnyTupleCaseList<TRemaining, TPath, ReturnTypeBound<TExpected>> = readonly [],
  >(
    entries: readonly [
      StaticGroupedTupleEntry<TRemaining, TPath, TTags, ExpectedBranchReturn<TExpected, R0>>,
      ...TRest,
    ] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TTags[number] | EntryTags<TRest>>,
    NextBranchOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>>,
  >(
    entries: TEntries &
      TupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries, ReturnTypeBound<TExpected>> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<const TEntries extends AnyTupleCaseList<TRemaining, TPath, ReturnTypeBound<TExpected>>>(
    entries: TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingByPath<TRemaining, TPath, EntryTags<TEntries>>,
    NextBranchOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial(
    entries: CompletionTupleCaseList<TRemaining, TPath, ReturnTypeBound<TExpected>>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TExpected>

  /** Compiles the matcher with an explicit fallback into a reusable function. */
  otherwise<const TResult = never>(
    handler: (value: TRemaining) => ExpectedBranchReturn<TExpected, TResult>,
  ): (value: TValue) => NextBranchOutput<TOutput, TExpected, TResult>

  /** Compiles an exhaustive matcher into a reusable function. */
  exhaustive(
    this: SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): (value: TValue) => TerminalBranchOutput<TOutput, TExpected>
}
