import type { PropertyPath } from './pattern-core.js'
import type { PathValue, TagFullyCovers, TagOverlaps } from './match-by-paths.js'

/**
 * Removes the tags handled by a `matchBy` branch from a value union.
 *
 * Members whose path value is fully covered drop out. Members that are only
 * partly covered stay, narrowed to the tags that are left, so a member such as
 * `{ status: 'a' | 'b' }` drops out once `'a'` and `'b'` have been handled by
 * separate branches.
 *
 * @typeParam TValue - Remaining value union.
 * @typeParam TPath - Selected path.
 * @typeParam TTag - Tags handled by the branch.
 * @see https://github.com/OpenWaggle/ts-match#matchby
 */
export type RemainingByPath<TValue, TPath extends PropertyPath, TTag> = TValue extends unknown
  ? TagFullyCovers<PathValue<TValue, TPath>, TTag> extends true
    ? never
    : TagOverlaps<PathValue<TValue, TPath>, TTag> extends true
      ? NarrowRemainingByPath<TValue, TPath, PathValue<TValue, TPath>, Exclude<PathValue<TValue, TPath>, TTag>>
      : TValue
  : never

/**
 * Narrows one partly covered member to the tags it has left.
 *
 * The member is intersected with a constraint on the selected path
 * (`TValue & { status: TLeft }`) instead of being rebuilt. An intersection keeps
 * the member assignable to its original type: property modifiers, class
 * identity and `#private` fields survive, type guards written against the
 * original member still apply, and repeated narrowing stays a flat
 * intersection instead of nesting deeper with every branch.
 *
 * When the constraint cannot narrow the path value exactly (for example a
 * broad `string` tag, where `Exclude<string, 'a'>` is still `string`), the
 * member is kept whole. It then stays in the remaining union, so `.exhaustive()`
 * keeps reporting it.
 *
 * @typeParam TValue - One member of the remaining value union.
 * @typeParam TPath - Selected path.
 * @typeParam TPathValue - The member's current value at `TPath`.
 * @typeParam TLeft - Tags of the member that are still unhandled.
 * @see https://github.com/OpenWaggle/ts-match#matchby
 */
export type NarrowRemainingByPath<TValue, TPath extends PropertyPath, TPathValue, TLeft> = [TPathValue] extends [TLeft]
  ? TValue
  : WithoutPathConstraint<TValue, TPath, TPathValue> & PathConstraint<TPath, TLeft> extends infer TNarrowed
    ? [PathValue<TNarrowed, TPath>] extends [TLeft]
      ? TNarrowed
      : TValue
    : TValue

/**
 * Drops the path constraint an earlier branch added to a member, so repeated
 * narrowing shows one constraint (`Member & { status: 'c' }`) instead of one
 * per branch. The new constraint is always narrower than the dropped one, so the
 * result is the same type. Keeps the member as is when no earlier constraint can
 * be found.
 */
export type WithoutPathConstraint<TValue, TPath extends PropertyPath, TPathValue> = TValue extends infer TBase &
  PathConstraint<TPath, TPathValue>
  ? unknown extends TBase
    ? TValue
    : TBase
  : TValue

/**
 * Object type that constrains the value at a `matchBy` path to `TLeft`.
 *
 * Keys stay optional, and `null` stays allowed on intermediate segments, while
 * `TLeft` still contains `undefined`, so a member whose path can be missing
 * keeps that case until `undefined` is handled.
 */
export type PathConstraint<TPath extends PropertyPath, TLeft> = TPath extends readonly PropertyKey[]
  ? TuplePathConstraint<TPath, TLeft>
  : TPath extends string
    ? DotPathConstraint<TPath, TLeft>
    : unknown

export type DotPathConstraint<TPath extends string, TLeft> = TPath extends `${infer THead}.${infer TTail}`
  ? PathKeyConstraint<THead, DotPathConstraint<TTail, TLeft>, TLeft, true>
  : PathKeyConstraint<TPath, TLeft, TLeft, false>

export type TuplePathConstraint<TPath extends readonly PropertyKey[], TLeft> = TPath extends readonly [
  infer THead extends PropertyKey,
  ...infer TTail extends PropertyKey[],
]
  ? TTail extends readonly []
    ? PathKeyConstraint<THead, TLeft, TLeft, false>
    : PathKeyConstraint<THead, TuplePathConstraint<TTail, TLeft>, TLeft, true>
  : unknown

export type PathKeyConstraint<
  TKey extends PropertyKey,
  TInner,
  TLeft,
  TIntermediate extends boolean,
> = undefined extends TLeft
  ? { readonly [K in TKey]?: TIntermediate extends true ? TInner | null | undefined : TInner }
  : { readonly [K in TKey]: TInner }
