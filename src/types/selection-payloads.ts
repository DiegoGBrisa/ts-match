import type {
  ArrayPattern,
  ExcludePattern,
  IntersectionPattern,
  OptionalPattern,
  UnionPattern,
} from './pattern-core.js'
import type {
  AnonymousSelectPattern,
  BuiltInPattern,
  CollectPattern,
  EntryMapPattern,
  ExactPattern,
  HomogeneousMapPattern,
  MapEntryPattern,
  NamedSelectPattern,
  NonEmptyArrayPattern,
  NonEmptyRecordPattern,
  RecordPattern,
  RestPattern,
  SetPattern,
  TuplePattern,
} from './pattern-collections.js'
import type {
  CollectNames,
  ContainsAnonymousSelection,
  RuntimeCaptureName,
  RuntimeCaptureNames,
} from './capture-detection.js'
import type { RuntimeComparableKey } from './collection-inference.js'
import type { MatchedValue } from './pattern-inference.js'
import type { Simplify, UnionToIntersection } from './pattern-utilities.js'

export type OptionalSelectionPayload<TPayload> = [TPayload] extends [never]
  ? never
  : TPayload extends object
    ? { [K in keyof TPayload]: TPayload[K] | undefined }
    : TPayload | undefined

export type MergeSelectPayloads<TLeft, TRight> = [TLeft] extends [never]
  ? TRight
  : [TRight] extends [never]
    ? TLeft
    : TLeft extends unknown
      ? TRight extends unknown
        ? TLeft extends object
          ? TRight extends object
            ? Simplify<TLeft & TRight>
            : TLeft
          : TLeft
        : never
      : never

export type SelectPayloadFromIntersection<
  TValue,
  TPatterns extends readonly unknown[],
  TAcc = never,
> = TPatterns extends readonly []
  ? TAcc
  : TPatterns extends readonly [infer THead, ...infer TTail]
    ? SelectPayloadFromIntersection<TValue, TTail, MergeSelectPayloads<TAcc, SelectPayload<TValue, THead>>>
    : TAcc

export type SelectPayload<TValue, TPattern> =
  TPattern extends AnonymousSelectPattern<infer TInner>
    ? MatchedValue<TValue, TInner>
    : TPattern extends NamedSelectPattern<infer TName, infer TInner>
      ? { [K in TName]: MatchedValue<TValue, TInner> }
      : TPattern extends CollectPattern<PropertyKey, infer TInner>
        ? SelectPayload<TValue, TInner>
        : TPattern extends UnionPattern<infer TPatterns>
          ? TPatterns[number] extends infer TArm
            ? TArm extends unknown
              ? SelectPayload<MatchedValue<TValue, TArm>, TArm>
              : never
            : never
          : TPattern extends IntersectionPattern<infer TPatterns>
            ? SelectPayloadFromIntersection<TValue, TPatterns>
            : TPattern extends OptionalPattern<infer TInner>
              ? OptionalSelectionPayload<SelectPayload<Exclude<TValue, undefined>, TInner>>
              : TPattern extends ArrayPattern<infer TInner>
                ? TValue extends readonly (infer TItem)[]
                  ? SelectPayload<TItem, TInner>
                  : never
                : TPattern extends NonEmptyArrayPattern<infer TInner>
                  ? TValue extends readonly (infer TItem)[]
                    ? SelectPayload<TItem, TInner>
                    : never
                  : TPattern extends TuplePattern<infer TItems>
                    ? SelectPayloadFromTuple<TValue, TItems>
                    : TPattern extends readonly unknown[]
                      ? SelectPayloadFromTuple<TValue, TPattern>
                      : TPattern extends ExactPattern<infer TInner>
                        ? SelectPayload<TValue, TInner>
                        : TPattern extends BuiltInPattern
                          ? never
                          : TPattern extends object
                            ? SelectPayloadFromObject<TValue, TPattern>
                            : never

export type ObjectSelectPayloadUnion<TValue, TPattern extends object> = {
  [K in keyof TPattern]-?: K extends keyof TValue ? SelectPayload<TValue[K], TPattern[K]> : never
}[keyof TPattern]

export type AnonymousSelectPayload<TValue, TPattern> =
  TPattern extends AnonymousSelectPattern<infer TInner>
    ? MatchedValue<TValue, TInner>
    : TPattern extends NamedSelectPattern<infer TName, infer TInner>
      ? { [K in TName]: MatchedValue<TValue, TInner> }
      : TPattern extends UnionPattern<infer TPatterns>
        ? TPatterns[number] extends infer TArm
          ? TArm extends unknown
            ? AnonymousSelectPayload<MatchedValue<TValue, TArm>, TArm>
            : never
          : never
        : TPattern extends IntersectionPattern<infer TPatterns>
          ? AnonymousSelectPayload<TValue, TPatterns[number]>
          : TPattern extends OptionalPattern<infer TInner>
            ? AnonymousSelectPayload<Exclude<TValue, undefined>, TInner> extends infer TInnerPayload
              ? [TInnerPayload] extends [never]
                ? never
                : TInnerPayload | undefined
              : never
            : TPattern extends TuplePattern<infer TItems>
              ? AnonymousSelectPayloadFromTuple<TValue, TItems>
              : TPattern extends readonly unknown[]
                ? AnonymousSelectPayloadFromTuple<TValue, TPattern>
                : TPattern extends ExactPattern<infer TInner>
                  ? AnonymousSelectPayload<TValue, TInner>
                  : TPattern extends BuiltInPattern
                    ? never
                    : TPattern extends object
                      ? {
                          [K in keyof TPattern]-?: K extends keyof TValue
                            ? AnonymousSelectPayload<TValue[K], TPattern[K]>
                            : never
                        }[keyof TPattern]
                      : never

export type AnonymousSelectPayloadFromTuple<TValue, TPatterns extends readonly unknown[]> = TValue extends readonly [
  infer THead,
  ...infer TTail,
]
  ? TPatterns extends readonly [infer PHead, ...infer PTail]
    ? PHead extends RestPattern<infer TRest>
      ? AnonymousSelectPayload<TValue[number], TRest>
      : AnonymousSelectPayload<THead, PHead> | AnonymousSelectPayloadFromTuple<TTail, PTail>
    : never
  : never

export type SelectPayloadFromObject<TValue, TPattern extends object> = UnionToIntersection<
  ObjectSelectPayloadUnion<TValue, TPattern>
>

export type SelectPayloadFromTuple<TValue, TPatterns extends readonly unknown[]> = UnionToIntersection<
  SelectPayloadFromTupleUnion<TValue, TPatterns>
>

export type SelectPayloadFromTupleUnion<TValue, TPatterns extends readonly unknown[]> = TValue extends readonly [
  infer THead,
  ...infer TTail,
]
  ? TPatterns extends readonly [infer PHead, ...infer PTail]
    ? PHead extends RestPattern<infer TRest>
      ? SelectPayload<TValue[number], TRest>
      : SelectPayload<THead, PHead> | SelectPayloadFromTupleUnion<TTail, PTail>
    : never
  : never

export type OptionalCollectValue<TValue, TPattern, TName extends PropertyKey> =
  | CollectValueForName<Exclude<TValue, undefined>, TPattern, TName>
  | (TName extends RuntimeCaptureNames<CollectNames<TPattern>> ? undefined : never)

export type RecordKeyForCollect<TValue> = TValue extends object ? RuntimeComparableKey<keyof TValue> : PropertyKey
export type RecordValueForCollect<TValue> = TValue extends object ? TValue[keyof TValue] : unknown
export type MapKeyForCollect<TValue> = TValue extends ReadonlyMap<infer TKey, unknown> ? TKey : unknown
export type MapValueForCollect<TValue> = TValue extends ReadonlyMap<unknown, infer TMapValue> ? TMapValue : unknown
export type SetValueForCollect<TValue> = TValue extends ReadonlySet<infer TItem> ? TItem : unknown
export type ArrayValueForCollect<TValue> = TValue extends readonly (infer TItem)[] ? TItem : unknown

export type CollectValueForName<TValue, TPattern, TName extends PropertyKey> =
  TPattern extends CollectPattern<infer TCollectName, infer TInner>
    ?
        | (TName extends RuntimeCaptureName<TCollectName> ? MatchedValue<TValue, TInner> : never)
        | CollectValueForName<MatchedValue<TValue, TInner>, TInner, TName>
    : TPattern extends AnonymousSelectPattern<infer TInner> | NamedSelectPattern<PropertyKey, infer TInner>
      ? CollectValueForName<TValue, TInner, TName>
      : TPattern extends UnionPattern<infer TPatterns> | IntersectionPattern<infer TPatterns>
        ? TPatterns[number] extends unknown
          ? CollectValueForName<TValue, TPatterns[number], TName>
          : never
        : TPattern extends ExcludePattern<infer TInner> | ExactPattern<infer TInner>
          ? CollectValueForName<TValue, TInner, TName>
          : TPattern extends OptionalPattern<infer TInner>
            ? OptionalCollectValue<TValue, TInner, TName>
            : TPattern extends
                  | ArrayPattern<infer TInner>
                  | NonEmptyArrayPattern<infer TInner>
                  | RestPattern<infer TInner>
              ? CollectValueForName<ArrayValueForCollect<TValue>, TInner, TName>
              : TPattern extends TuplePattern<infer TItems>
                ? CollectValueForName<ArrayValueForCollect<TValue>, TItems[number], TName>
                : TPattern extends
                      | RecordPattern<infer TKey, infer TRecordValue>
                      | NonEmptyRecordPattern<infer TKey, infer TRecordValue>
                  ?
                      | CollectValueForName<RecordKeyForCollect<TValue>, TKey, TName>
                      | CollectValueForName<RecordValueForCollect<TValue>, TRecordValue, TName>
                  : TPattern extends HomogeneousMapPattern<infer TKey, infer TValuePattern>
                    ?
                        | CollectValueForName<MapKeyForCollect<TValue>, TKey, TName>
                        | CollectValueForName<MapValueForCollect<TValue>, TValuePattern, TName>
                    : TPattern extends EntryMapPattern<infer TEntries>
                      ? TEntries extends readonly MapEntryPattern[]
                        ? TEntries[number] extends readonly [infer TKey, infer TValuePattern]
                          ?
                              | CollectValueForName<MapKeyForCollect<TValue>, TKey, TName>
                              | CollectValueForName<MapValueForCollect<TValue>, TValuePattern, TName>
                          : never
                        : never
                      : TPattern extends SetPattern<infer TPatterns, 'homogeneous' | 'values'>
                        ? TPatterns[number] extends unknown
                          ? CollectValueForName<SetValueForCollect<TValue>, TPatterns[number], TName>
                          : never
                        : TPattern extends readonly unknown[]
                          ? CollectValueForName<ArrayValueForCollect<TValue>, TPattern[number], TName>
                          : TPattern extends object
                            ? {
                                [K in keyof TPattern]-?: K extends keyof TValue
                                  ? CollectValueForName<TValue[K], TPattern[K], TName>
                                  : CollectValueForName<unknown, TPattern[K], TName>
                              }[keyof TPattern]
                            : never

export type CollectPayloadNames<TPattern> =
  CollectNames<TPattern> extends infer TName ? RuntimeCaptureNames<TName> : never

export type CollectPayload<TValue, TPattern> = [CollectPayloadNames<TPattern>] extends [never]
  ? never
  : Simplify<{ [K in CollectPayloadNames<TPattern>]: CollectValueForName<TValue, TPattern, K>[] }>

export type MergeCapturePayload<TSelect, TCollect> = [TSelect] extends [never]
  ? TCollect
  : [TCollect] extends [never]
    ? TSelect
    : TSelect extends object
      ? TCollect extends object
        ? TSelect & TCollect
        : TSelect
      : TSelect

type HasDirectUnion<TPatterns extends readonly unknown[]> =
  Extract<TPatterns[number], UnionPattern<readonly unknown[]>> extends never ? false : true

type ExpandIntersectionMembers<TPatterns extends readonly unknown[]> = TPatterns extends readonly []
  ? readonly []
  : TPatterns extends readonly [infer THead, ...infer TTail]
    ? (THead extends UnionPattern<infer TOptions> ? TOptions[number] : THead) extends infer TMember
      ? TMember extends unknown
        ? ExpandIntersectionMembers<TTail> extends infer TRest extends readonly unknown[]
          ? readonly [TMember, ...TRest]
          : never
        : never
      : never
    : TPatterns

type HandlerInputForLeafPattern<TValue, TPattern> =
  ContainsAnonymousSelection<TPattern> extends true
    ? AnonymousSelectPayload<MatchedValue<TValue, TPattern>, TPattern> extends infer TAnonymous
      ? [TAnonymous] extends [never]
        ? MatchedValue<TValue, TPattern>
        : TAnonymous
      : never
    : MergeCapturePayload<
          SelectPayload<MatchedValue<TValue, TPattern>, TPattern>,
          CollectPayload<MatchedValue<TValue, TPattern>, TPattern>
        > extends infer TCapture
      ? [TCapture] extends [never]
        ? MatchedValue<TValue, TPattern>
        : Simplify<TCapture>
      : never

/**
 * Computes the value passed to a `match(...).with(...)` handler.
 */
export type HandlerInput<TValue, TPattern> = TPattern extends unknown
  ? Simplify<HandlerInputForPattern<TValue, TPattern>>
  : never

export type HandlerInputForPattern<TValue, TPattern> =
  TPattern extends UnionPattern<infer TPatterns>
    ? HandlerInput<TValue, TPatterns[number]>
    : TPattern extends IntersectionPattern<infer TPatterns>
      ? HasDirectUnion<TPatterns> extends true
        ? ExpandIntersectionMembers<TPatterns> extends infer TExpanded extends readonly unknown[]
          ? TExpanded extends unknown
            ? HandlerInputForLeafPattern<TValue, IntersectionPattern<TExpanded>>
            : never
          : never
        : HandlerInputForLeafPattern<TValue, TPattern>
      : TPattern extends OptionalPattern<infer TInner>
        ? Extract<TValue, undefined> | HandlerInput<Exclude<TValue, undefined>, TInner>
        : HandlerInputForLeafPattern<TValue, TPattern>

/**
 * Value type produced by `isMatching` and `assertMatching` after a successful check.
 */
export type GuardedValue<TValue, TPattern> = TValue & MatchedValue<TValue, TPattern>
