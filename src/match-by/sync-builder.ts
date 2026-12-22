import type {
  CaseMap,
  CoveredByPath,
  DiagnosticArgs,
  Discriminant,
  ExhaustiveEntriesArgument,
  ExtractByPath,
  GroupEntry,
  MatchByTagsArgument,
  NoExtraKeys,
  NonExhaustiveMatchByArgument,
  ObjectCaseKeys,
  ObjectCaseMapArgument,
  ObjectCaseMapSupportArgument,
  PartialEntriesArgument,
  PathValue,
  PropertyPath,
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
  PathTagTuple,
  RemainingAfterMap,
  StaticGroupedTupleEntry,
  TupleEntryArgument,
  TupleEntryArguments,
  TupleEntryListTags,
  TupleEntryTag,
} from './types.js'

type NextOutput<TOutput, TExpected, TResult> = [unknown] extends [TExpected] ? TOutput | TResult : TExpected
type TerminalOutput<TOutput, TExpected> = [unknown] extends [TExpected] ? TOutput : TExpected
type CaseMapBound<TValue, TPath extends PropertyPath, TTags, TExpected> = [unknown] extends [TExpected]
  ? CaseMap<TValue, TPath, TTags>
  : {
      [K in keyof CaseMap<TValue, TPath, TTags>]: (value: Parameters<CaseMap<TValue, TPath, TTags>[K]>[0]) => TExpected
    }

/**
 * Fluent synchronous discriminant matcher returned by `matchBy(value, path)`.
 *
 * Dispatch tags with `.with(...)`, `.when(...)`, `.partial(...)`, or exhaustive
 * `.cases(...)`. Finish chained matchers with `.exhaustive()` or `.otherwise(...)`.
 *
 * @see https://github.com/DiegoGBrisa/ts-match#matchby
 */
export interface SyncMatchByBuilder<TValue, TPath extends PropertyPath, TRemaining, TOutput, TExpected = unknown> {
  /** Constrains all subsequent branch handlers and terminal results to `TResult`. */
  returnType<TResult>(): SyncMatchByBuilder<TValue, TPath, TRemaining, TOutput, TResult>

  /**
   * Matches one or more discriminant tags at the selected path and passes the narrowed value to `handler`.
   *
   * @see https://github.com/DiegoGBrisa/ts-match#withtags-handler
   */
  with<const TTags extends PathTagTuple<TRemaining, TPath>, const TResult extends TExpected>(
    ...args: [...tags: TTags, handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult]
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Diagnostic fallback overload for invalid or impossible `matchBy` tags. */
  with<const TTags extends readonly [Discriminant, ...Discriminant[]], const TResult extends TExpected>(
    ...args: [
      ...tags: MatchByTagsArgument<TRemaining, TPath, TTags>,
      handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult,
    ]
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch evaluated against the current remaining value. */
  when<TGuarded extends TRemaining, const TResult extends TExpected>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => TResult,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch evaluated against the current remaining value. */
  when<const TResult extends TExpected>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => TResult,
  ): SyncMatchByBuilder<TValue, TPath, TRemaining, NextOutput<TOutput, TExpected, TResult>, TExpected>

  /**
   * Exhaustively handles every remaining tag using an object case map, callback group list, or tuple entry array.
   *
   * @see https://github.com/DiegoGBrisa/ts-match#cases
   */
  cases<const THandlers extends Partial<CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>>(
    handlers: CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapSupportArgument<PathValue<TRemaining, TPath>> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): NextOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>

  /** Exhaustively handles remaining tags via a callback-local `group` helper with contextual handler inference. */
  cases<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 extends TExpected,
    const TRest extends AnyTupleCaseList<TRemaining, TPath>,
  >(
    entries: readonly [StaticGroupedTupleEntry<TRemaining, TPath, TTags, R0>, ...TRest] &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): NextOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>

  cases<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends TExpected>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>],
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>
    >
  ): NextOutput<TOutput, TExpected, R0>

  cases<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries & TupleEntryArguments<TRemaining, TPath, TTagEntries>,
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>
    >
  ): NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries> &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const THandlers extends Partial<CaseMap<TRemaining, TPath, PathValue<TRemaining, TPath>>>>(
    handlers: CaseMap<TRemaining, TPath, PathValue<TRemaining, TPath>> &
      THandlers &
      ObjectCaseMapArgument<PathValue<TRemaining, TPath>, THandlers> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): never

  /**
   * Handles a subset of tags before chaining further branches or `.otherwise(...)`.
   *
   * @see https://github.com/DiegoGBrisa/ts-match#partialotherwise
   */
  partial<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, EntryTags<TEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    TTags = PathValue<TRemaining, TPath>,
    THandlers extends Partial<CaseMapBound<TRemaining, TPath, TTags, TExpected>> = Partial<
      CaseMapBound<TRemaining, TPath, TTags, TExpected>
    >,
  >(
    handlers: THandlers & NoExtraKeys<THandlers, ObjectCaseKeys<TTags>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    RemainingAfterMap<TRemaining, TPath, TTags, keyof THandlers>,
    NextOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>,
    TExpected
  >

  partial<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends TExpected>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<readonly [T0]>>>,
    NextOutput<TOutput, TExpected, R0>,
    TExpected
  >

  partial<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 extends TExpected,
    const TRest extends AnyTupleCaseList<TRemaining, TPath>,
  >(
    entries: readonly [StaticGroupedTupleEntry<TRemaining, TPath, TTags, R0>, ...TRest] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number] | EntryTags<TRest>>>,
    NextOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      TupleEntryArguments<TRemaining, TPath, TTagEntries> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, EntryTags<TEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial(
    entries: CompletionTupleCaseList<TRemaining, TPath>,
  ): SyncMatchByBuilder<TValue, TPath, TRemaining, TOutput, TExpected>

  /** Finishes the matcher with an explicit fallback invoked for any remaining unhandled tags. */
  otherwise<const TResult extends TExpected>(
    handler: (value: TRemaining) => TResult,
  ): NextOutput<TOutput, TExpected, TResult>

  /**
   * Finishes the matcher and requires every possible tag at the selected path to be handled.
   *
   * @throws {NonExhaustiveMatchError} When runtime data reaches an unhandled tag.
   */
  exhaustive(
    this: SyncMatchByBuilder<TValue, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): TerminalOutput<TOutput, TExpected>
}
