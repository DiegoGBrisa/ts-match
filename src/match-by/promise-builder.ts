import type {
  AwaitedReturn,
  CaseMap,
  CoveredByPath,
  DiagnosticArgs,
  Discriminant,
  ExhaustiveEntriesArgument,
  ExtractByPath,
  GroupEntry,
  MatchByTagsArgument,
  MatchPromiseResult,
  NoExtraKeys,
  NonExhaustiveMatchByArgument,
  ObjectCaseKeys,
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
  TupleEntryArgument,
  TupleEntryArguments,
  TupleEntryListTags,
  TupleEntryTag,
} from './types.js'

type PromiseBranchBound<TExpected> = [unknown] extends [TExpected] ? unknown : TExpected | PromiseLike<TExpected>
type NextPromiseOutput<TOutput, TExpected, TResult> = [unknown] extends [TExpected] ? TOutput | TResult : TExpected
type TerminalPromiseOutput<TOutput, TExpected> = [unknown] extends [TExpected] ? TOutput : TExpected
type PromiseCaseMapBound<TValue, TPath extends PropertyPath, TTags, TExpected> = [unknown] extends [TExpected]
  ? CaseMap<TValue, TPath, TTags>
  : {
      [K in keyof CaseMap<TValue, TPath, TTags>]: (
        value: Parameters<CaseMap<TValue, TPath, TTags>[K]>[0],
      ) => PromiseBranchBound<TExpected>
    }

/**
 * Fluent promise-aware discriminant matcher returned by `matchBy.promise(valueOrPromise, path)`.
 *
 * Resolves maybe-promise inputs internally, infers paths and tags from
 * `Awaited<TInput>`, and normalizes terminal outputs to promises.
 *
 * @see https://github.com/DiegoGBrisa/ts-match#matchbypromise
 */
export interface PromiseMatchByBuilder<TInput, TPath extends PropertyPath, TRemaining, TOutput, TExpected = unknown> {
  /** Constrains all subsequent branch handlers and resolved terminal outputs to `TResult`. */
  returnType<TResult>(): PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TResult>

  /** Matches one or more discriminant tags on the resolved value. */
  with<const TTags extends PathTagTuple<TRemaining, TPath>, const TResult extends PromiseBranchBound<TExpected>>(
    ...args: [...tags: TTags, handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult]
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextPromiseOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Diagnostic fallback overload for invalid or impossible tags. */
  with<
    const TTags extends readonly [Discriminant, ...Discriminant[]],
    const TResult extends PromiseBranchBound<TExpected>,
  >(
    ...args: [
      ...tags: MatchByTagsArgument<TRemaining, TPath, TTags>,
      handler: (value: ExtractByPath<TRemaining, TPath, TTags[number]>) => TResult,
    ]
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TTags[number]>>,
    NextPromiseOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a type-guard predicate branch evaluated against the resolved remaining value. */
  when<TGuarded extends TRemaining, const TResult extends PromiseBranchBound<TExpected>>(
    predicate: (value: TRemaining) => value is TGuarded,
    handler: (value: TGuarded) => TResult,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, TGuarded>,
    NextPromiseOutput<TOutput, TExpected, TResult>,
    TExpected
  >

  /** Adds a boolean predicate branch evaluated against the resolved remaining value. */
  when<const TResult extends PromiseBranchBound<TExpected>>(
    predicate: (value: TRemaining) => boolean,
    handler: (value: TRemaining) => TResult,
  ): PromiseMatchByBuilder<TInput, TPath, TRemaining, NextPromiseOutput<TOutput, TExpected, TResult>, TExpected>

  /** Exhaustively handles remaining tags on the resolved value and returns a promise. */
  cases<
    const THandlers extends Partial<PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected>>,
  >(
    handlers: PromiseCaseMapBound<TRemaining, TPath, PathValue<TRemaining, TPath>, TExpected> &
      THandlers &
      ObjectCaseMapSupportArgument<PathValue<TRemaining, TPath>> &
      NoExtraKeys<THandlers, ObjectCaseKeys<PathValue<TRemaining, TPath>>>,
  ): Promise<
    AwaitedReturn<
      NextPromiseOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>
    >
  >

  cases<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends PromiseBranchBound<TExpected>>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>],
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>
    >
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, R0>>>

  cases<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries & TupleEntryArguments<TRemaining, TPath, TTagEntries>,
    ...diagnostic: DiagnosticArgs<
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>
    >
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries> &
      ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  cases<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & ExhaustiveEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>>>

  /** Handles a subset of tags on the resolved value before `.otherwise(...)` or `.safeOtherwise(...)`. */
  partial<const TEntries extends readonly GroupEntry<readonly Discriminant[], unknown>[]>(
    builder: (
      group: CaseBuilder<TRemaining, TPath>,
    ) => TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, EntryTags<TEntries>>>,
    NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>,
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
    NextPromiseOutput<TOutput, TExpected, ReturnType<Extract<THandlers[keyof THandlers], AnyCaseHandler>>>,
    TExpected
  >

  partial<const T0 extends TupleEntryTag<TRemaining, TPath>, const R0 extends PromiseBranchBound<TExpected>>(
    entries: readonly [TupleEntryArgument<TRemaining, TPath, T0, R0>] &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<readonly [T0]>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<readonly [T0]>>>,
    NextPromiseOutput<TOutput, TExpected, R0>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly TupleEntryTag<TRemaining, TPath>[],
    const TEntries extends TupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      TupleEntryArguments<TRemaining, TPath, TTagEntries> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>>,
    NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<
    const TTagEntries extends readonly DiagnosticTupleEntryTag[],
    const TEntries extends DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries>,
  >(
    entries: TEntries &
      DiagnosticTupleEntryArguments<TRemaining, TPath, TTagEntries> &
      PartialEntriesArgument<PathValue<TRemaining, TPath>, TupleEntryListTags<TTagEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, TupleEntryListTags<TTagEntries>>>,
    NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial<const TEntries extends AnyTupleCaseList<TRemaining, TPath>>(
    entries: TEntries & PartialEntriesArgument<PathValue<TRemaining, TPath>, EntryTags<TEntries>>,
  ): PromiseMatchByBuilder<
    TInput,
    TPath,
    Exclude<TRemaining, CoveredByPath<TRemaining, TPath, EntryTags<TEntries>>>,
    NextPromiseOutput<TOutput, TExpected, EntryReturn<TEntries>>,
    TExpected
  >

  partial(
    entries: CompletionTupleCaseList<TRemaining, TPath>,
  ): PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected>

  /** Finishes the promise matcher with an explicit fallback handler. */
  otherwise<const TResult extends PromiseBranchBound<TExpected>>(
    handler: (value: TRemaining) => TResult,
  ): Promise<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, TResult>>>

  /** Safe fallback terminal resolving to `{ ok: true, value } | { ok: false, error }`. */
  safeOtherwise<const TResult extends PromiseBranchBound<TExpected>>(
    handler: (value: TRemaining) => TResult,
  ): Promise<MatchPromiseResult<AwaitedReturn<NextPromiseOutput<TOutput, TExpected, TResult>>>>

  /** Finishes the promise matcher and requires every possible tag to be handled. */
  exhaustive(
    this: PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): Promise<AwaitedReturn<TerminalPromiseOutput<TOutput, TExpected>>>

  /** Safe exhaustive terminal resolving to `{ ok: true, value } | { ok: false, error }`. */
  safeExhaustive(
    this: PromiseMatchByBuilder<TInput, TPath, TRemaining, TOutput, TExpected> &
      NonExhaustiveMatchByArgument<TRemaining, TPath>,
  ): Promise<MatchPromiseResult<AwaitedReturn<TerminalPromiseOutput<TOutput, TExpected>>>>
}
