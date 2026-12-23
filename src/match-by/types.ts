import type {
  CaseMap,
  CasesEntry,
  Discriminant,
  ExpectedBranchReturn,
  ExpectedPromiseBranchReturn,
  ExtractByPath,
  GroupEntry,
  IsUnsetReturnType,
  MatchByTagsArgument,
  NormalizedCaseKey,
  PathValue,
  PromiseReturnTypeBound,
  PropertyPath,
  RemainingByPath,
  ReturnTypeBound,
  UnsetReturnType,
} from '../types/index.js'
import type { PromiseMatchByBuilder } from './promise-builder.js'
import type { SyncMatchByBuilder } from './sync-builder.js'

export type CaseMapBound<TValue, TPath extends PropertyPath, TTags, TExpected> =
  IsUnsetReturnType<TExpected> extends true
    ? CaseMap<TValue, TPath, TTags>
    : {
        [K in keyof CaseMap<TValue, TPath, TTags>]: (
          value: Parameters<CaseMap<TValue, TPath, TTags>[K]>[0],
        ) => ReturnTypeBound<TExpected>
      }

export type PromiseCaseMapBound<TValue, TPath extends PropertyPath, TTags, TExpected> =
  IsUnsetReturnType<TExpected> extends true
    ? CaseMap<TValue, TPath, TTags>
    : {
        [K in keyof CaseMap<TValue, TPath, TTags>]: (
          value: Parameters<CaseMap<TValue, TPath, TTags>[K]>[0],
        ) => PromiseReturnTypeBound<TExpected>
      }

export type AnyCaseHandler = (value: never) => unknown
export type UnknownHandler = (value: unknown) => unknown
export type CaseInputBuilder = (
  groupBuilder: (...args: readonly unknown[]) => GroupEntry<readonly Discriminant[], unknown>,
) => unknown

export interface IndexableObject {
  readonly [key: string]: unknown
  readonly [key: symbol]: unknown
}

export type PathTag<TValue, TPath extends PropertyPath> = Extract<PathValue<TValue, TPath>, Discriminant>
export type PathTagTuple<TValue, TPath extends PropertyPath> = readonly [
  PathTag<TValue, TPath>,
  ...PathTag<TValue, TPath>[],
]

export type TupleCase<TValue, TPath extends PropertyPath, TResultBound = unknown> =
  PathTag<TValue, TPath> extends infer TTag extends Discriminant
    ? TTag extends Discriminant
      ?
          | readonly [TTag, (value: ExtractByPath<TValue, TPath, TTag>) => TResultBound]
          | GroupEntry<readonly [TTag], (value: ExtractByPath<TValue, TPath, TTag>) => TResultBound>
      : never
    : never

export type GroupedTupleCase<TValue, TPath extends PropertyPath, TResultBound = unknown> =
  | readonly [
      readonly [PathTag<TValue, TPath>, ...PathTag<TValue, TPath>[]],
      (value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => TResultBound,
    ]
  | readonly [
      readonly PathTag<TValue, TPath>[],
      (value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => TResultBound,
    ]
  | GroupEntry<readonly Discriminant[], (value: never) => TResultBound>
  | CasesEntry<(value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => TResultBound>

export type AnyTupleCase<TValue, TPath extends PropertyPath, TResultBound = unknown> =
  | TupleCase<TValue, TPath, TResultBound>
  | GroupedTupleCase<TValue, TPath, TResultBound>
export type AnyTupleCaseList<TValue, TPath extends PropertyPath, TResultBound = unknown> = readonly AnyTupleCase<
  TValue,
  TPath,
  TResultBound
>[]

export type CompletionTupleTag<TValue, TPath extends PropertyPath> = PathTag<TValue, TPath>
export type CompletionTupleCase<TValue, TPath extends PropertyPath, TResultBound = unknown> =
  | readonly [
      CompletionTupleTag<TValue, TPath>,
      (value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => TResultBound,
    ]
  | readonly [
      readonly [CompletionTupleTag<TValue, TPath>, ...CompletionTupleTag<TValue, TPath>[]],
      (value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => TResultBound,
    ]
export type CompletionTupleCaseList<
  TValue,
  TPath extends PropertyPath,
  TResultBound = unknown,
> = readonly CompletionTupleCase<TValue, TPath, TResultBound>[]

export type TupleEntryTag<TValue, TPath extends PropertyPath> =
  | PathTag<TValue, TPath>
  | readonly [PathTag<TValue, TPath>, ...PathTag<TValue, TPath>[]]
export type TupleEntryArgument<
  TValue,
  TPath extends PropertyPath,
  TTagEntry extends TupleEntryTag<TValue, TPath>,
  TResult,
> = TTagEntry extends readonly PathTag<TValue, TPath>[]
  ? readonly [
      tags: TTagEntry & readonly [PathTag<TValue, TPath>, ...PathTag<TValue, TPath>[]],
      handler: (value: ExtractByPath<TValue, TPath, TTagEntry[number]>) => TResult,
    ]
  : TTagEntry extends Discriminant
    ? readonly [tag: TTagEntry, handler: (value: ExtractByPath<TValue, TPath, TTagEntry>) => TResult]
    : never

export type TupleEntryArguments<
  TValue,
  TPath extends PropertyPath,
  TTagEntries extends readonly TupleEntryTag<TValue, TPath>[],
  TResultBound = unknown,
> = {
  readonly [K in keyof TTagEntries]: TupleEntryArgument<TValue, TPath, TTagEntries[K], TResultBound>
}

export type StaticGroupedTupleEntry<
  TValue,
  TPath extends PropertyPath,
  TTags extends PathTagTuple<TValue, TPath>,
  TResult,
> = readonly [
  tags: TTags & readonly [PathTag<TValue, TPath>, ...PathTag<TValue, TPath>[]],
  handler: (value: ExtractByPath<TValue, TPath, TTags[number]>) => TResult,
]

export type DiagnosticTupleEntryTag = Discriminant | readonly [Discriminant, ...Discriminant[]]
export type DiagnosticTupleEntryArgument<
  TValue,
  TPath extends PropertyPath,
  TTagEntry extends DiagnosticTupleEntryTag,
  TResult,
> = TTagEntry extends readonly Discriminant[]
  ? readonly [
      tags: TTagEntry & readonly [Discriminant, ...Discriminant[]],
      handler: (value: ExtractByPath<TValue, TPath, TTagEntry[number]>) => TResult,
    ]
  : TTagEntry extends Discriminant
    ? readonly [tag: TTagEntry, handler: (value: ExtractByPath<TValue, TPath, TTagEntry>) => TResult]
    : never

export type DiagnosticTupleEntryArguments<
  TValue,
  TPath extends PropertyPath,
  TTagEntries extends readonly DiagnosticTupleEntryTag[],
  TResultBound = unknown,
> = {
  readonly [K in keyof TTagEntries]: DiagnosticTupleEntryArgument<TValue, TPath, TTagEntries[K], TResultBound>
}

export type TupleEntryListTags<TTagEntries extends readonly unknown[]> = TTagEntries[number] extends infer TEntryTag
  ? TEntryTag extends readonly Discriminant[]
    ? StaticEntryTags<TEntryTag>
    : TEntryTag extends Discriminant
      ? TEntryTag
      : never
  : never

type CaseBuilderReturn<TExpected, TPromise extends boolean, TResult> = TPromise extends true
  ? ExpectedPromiseBranchReturn<TExpected, TResult>
  : ExpectedBranchReturn<TExpected, TResult>

export type CaseBuilder<
  TValue,
  TPath extends PropertyPath,
  TExpected = UnsetReturnType,
  TPromise extends boolean = false,
> = {
  <const TTags extends PathTagTuple<TValue, TPath>, const TResult = never>(
    ...args: [
      ...tags: TTags,
      handler: (value: ExtractByPath<TValue, TPath, TTags[number]>) => CaseBuilderReturn<TExpected, TPromise, TResult>,
    ]
  ): GroupEntry<
    TTags,
    (value: ExtractByPath<TValue, TPath, TTags[number]>) => CaseBuilderReturn<TExpected, TPromise, TResult>
  >

  <const TTags extends PathTagTuple<TValue, TPath>, const TResult = never>(
    tags: TTags & readonly [PathTag<TValue, TPath>, ...PathTag<TValue, TPath>[]],
    handler: (value: ExtractByPath<TValue, TPath, TTags[number]>) => CaseBuilderReturn<TExpected, TPromise, TResult>,
  ): GroupEntry<
    TTags,
    (value: ExtractByPath<TValue, TPath, TTags[number]>) => CaseBuilderReturn<TExpected, TPromise, TResult>
  >

  <const TResult = never>(
    tags: readonly PathTag<TValue, TPath>[],
    handler: (
      value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>,
    ) => CaseBuilderReturn<TExpected, TPromise, TResult>,
  ): GroupEntry<
    readonly PathTag<TValue, TPath>[],
    (value: ExtractByPath<TValue, TPath, PathTag<TValue, TPath>>) => CaseBuilderReturn<TExpected, TPromise, TResult>
  >

  <const TTags extends readonly [Discriminant, ...Discriminant[]], const TResult = never>(
    ...args:
      | [
          ...tags: MatchByTagsArgument<TValue, TPath, TTags>,
          handler: (
            value: ExtractByPath<TValue, TPath, TTags[number]>,
          ) => CaseBuilderReturn<TExpected, TPromise, TResult>,
        ]
      | [
          tags: TTags & MatchByTagsArgument<TValue, TPath, TTags>,
          handler: (
            value: ExtractByPath<TValue, TPath, TTags[number]>,
          ) => CaseBuilderReturn<TExpected, TPromise, TResult>,
        ]
  ): GroupEntry<
    TTags,
    (value: ExtractByPath<TValue, TPath, TTags[number]>) => CaseBuilderReturn<TExpected, TPromise, TResult>
  >
}

export interface RuntimeTagCase {
  readonly tags?: readonly unknown[]
  readonly map?: IndexableObject
  readonly predicate?: (value: unknown) => boolean
  readonly handler?: UnknownHandler
}

export type EntryReturn<TEntries extends readonly unknown[]> = TEntries[number] extends infer TEntry
  ? TEntry extends readonly [unknown, infer THandler]
    ? THandler extends (value: never) => infer TResult
      ? TResult
      : never
    : TEntry extends { readonly handler: infer THandler }
      ? THandler extends (value: never) => infer TResult
        ? TResult
        : never
      : never
  : never

export type StaticEntryTags<TTags extends readonly Discriminant[]> = number extends TTags['length']
  ? never
  : TTags[number]

export type EntryTags<TEntries extends readonly unknown[]> = TEntries[number] extends infer TEntry
  ? TEntry extends readonly [infer TTags extends readonly Discriminant[], unknown]
    ? StaticEntryTags<TTags>
    : TEntry extends readonly [infer TTag extends Discriminant, unknown]
      ? TTag
      : TEntry extends { readonly tags: infer TTags extends readonly Discriminant[] }
        ? StaticEntryTags<TTags>
        : never
  : never

/**
 * Blocks inference from a type-guard parameter, so `TGuarded` is inferred from
 * the guard's `value is ...` type only.
 */
export type NoInferGuard<T> = [T][T extends unknown ? 0 : never]

/**
 * Handler value for a type-guard `.when(...)` written against the original
 * union whose guarded type is not a subtype of the remaining union. Members the
 * guard fully covers pass through unchanged; members it only overlaps are
 * intersected with the guarded type.
 */
export type GuardedRemaining<TRemaining, TGuarded> = TRemaining extends unknown
  ? [TRemaining] extends [TGuarded]
    ? TRemaining
    : TRemaining & TGuarded
  : never

/**
 * Lets the wide type-guard `.when(...)` overload apply only when the guard can
 * match a remaining member. A guard for members that earlier branches already
 * handled falls through to the boolean overload, as before, instead of giving
 * its handler a `never` value.
 */
export type GuardOverlapsRemainingArgument<TRemaining, TGuarded> = [GuardedRemaining<TRemaining, TGuarded>] extends [
  never,
]
  ? never
  : unknown

/**
 * Remaining value union after an object-map `.partial({...})`.
 *
 * A tag counts as handled when one of the map keys has the same JavaScript
 * property key, so numeric and boolean tags (`200`, `true`) are covered by
 * their keys (`200`/`'200'`, `true`/`'true'`) just as runtime lookup does.
 */
export type RemainingAfterMap<TValue, TPath extends PropertyPath, TTags, TKeys> = RemainingByPath<
  TValue,
  TPath,
  TTags extends unknown
    ? [NormalizedCaseKey<TTags>] extends [never]
      ? never
      : NormalizedCaseKey<TTags> extends NormalizedCaseKey<TKeys>
        ? TTags
        : never
    : never
>

export type MatchByBuilder<
  TValue,
  TPath extends PropertyPath,
  TRemaining,
  TOutput,
  TPromise extends boolean,
  TExpected = UnsetReturnType,
> = TPromise extends true
  ? PromiseMatchByBuilder<TValue, TPath, TRemaining, TOutput, TExpected>
  : SyncMatchByBuilder<TValue, TPath, TRemaining, TOutput, TExpected>
