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
  TExpected = unknown,
> {
  /** Constrains all subsequent branch handlers and compiled function output to `TResult`. */
  returnType<TResult>(): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TResult>

  /** Matches one or more discriminant tags at the selected path. */
  with<const TTags extends PathTagTuple<TRemaining, TPath>, const TResult extends TExpected>(
    ...args: [...tags: TTags, handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult]
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  with<const TTags extends readonly [Discriminant, ...Discriminant[]], const TResult extends TExpected>(
    ...args: [
      ...tags: MatchByTagsArgument<TRemaining, TPath, TTags>,
      handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult,
    ]
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch to the compiled matcher. */
  when<TGuarded extends TRemaining, const TResult extends TExpected>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => TResult,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch to the compiled matcher. */
  when<const TResult extends TExpected>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => TResult,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, NextOutput<TOutput, TExpected, TResult>, TExpected>

  /** Compiles an exhaustive object map, callback group list, or tuple entry array into a reusable function. */
  cases<const THandlers extends Partial<CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>>(
    handlers: CaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapSupportArgument<PathValue<TRemaining, TPath>> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): (value: TValue) => NextOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>

  cases<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): (value: TValue) => NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTags extends PathTagTuple<TRemaining, TPath>,
    const R0 extends TExpected,
    const TRest extends AnyTupleCaseList<TRemaining, TPath>,
  >(
    entries: readonly [StaticGroupedTupleEntry<TRemaining, TPath, TTags, R0>, ...TRest] &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TTags[number] | EntryTags<TRest>>,
  ): (value: TValue) => NextOutput<TOutput, TExpected, R0 | EntryReturn<TRest>>

  cases<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends TExpected>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>],
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>
    >
  ): (value: TValue) => NextOutput<TOutput, TExpected, R0>

  cases<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries & TupleEntryArguments<TRemaining, TPath, TTagEntries>,
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>
    >
  ): (value: TValue) => NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries> &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): (value: TValue) => NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): (value: TValue) => NextOutput<TOutput, TExpected, EntryReturn<TEntries>>

  cases<const THandlers extends Partial<CaseMap<TRemaining, TPath, PathValue<TRemaining, TPath>>>>(
    handlers: CaseMap<TRemaining, TPath, PathValue<TRemaining, TPath>> &
      THandlers &
      ObjectCaseMapArgument<PathValue<TRemaining, TPath>, THandlers> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): never

  /** Handles a subset of tags before chaining further branches or `.otherwise(...)`. */
  partial<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByHandlerBuilder<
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
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    RemainingAfterMap<TRemaining, TPath, TTags, keyof THandlers>,
    NextOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>,
    TExpected
  >

  partial<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends TExpected>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<readonly [T0]>>>,
    NextOutput<TOutput, TExpected, R0>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      TupleEntryArguments<TRemaining, TPath, TTagEntries> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): SyncMatchByHandlerBuilder<
    TValue,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, EntryTags<TEntries>>>,
    NextOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial(
    entries: CompletionTupleCaseList<TRemaining, TPath>,
  ): SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TExpected>

  /** Compiles the matcher with an explicit fallback into a reusable function. */
  otherwise<const TResult extends TExpected>(
    handler: (value: TRemaining) => TResult,
  ): (value: TValue) => NextOutput<TOutput, TExpected, TResult>

  /** Compiles an exhaustive matcher into a reusable function. */
  exhaustive(
    this: SyncMatchByHandlerBuilder<TValue, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): (value: TValue) => TerminalOutput<TOutput, TExpected>
}
