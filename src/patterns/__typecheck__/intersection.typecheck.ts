import { isMatching, match, P, pIntersection, type InferPattern, type IntersectionPattern } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

const _combined = P.intersection({ id: P.string }, { active: true })
type _CombinedType = Expect<
  Equal<typeof _combined, IntersectionPattern<readonly [{ readonly id: typeof P.string }, { readonly active: true }]>>
>
type _InferredCombined = Expect<Equal<InferPattern<typeof _combined>, { id: string; active: true }>>

declare const unknownInput: unknown
if (isMatching(pIntersection({ id: P.string }, { count: P.number }), unknownInput)) {
  type _Narrowed = Expect<Equal<typeof unknownInput, { id: string; count: number }>>
}

type Event =
  | { type: 'user'; id: string; active: true }
  | { type: 'user'; id: string; active: false }
  | { type: 'guest' }

declare const event: Event

const _label = match(event)
  .with(P.intersection({ type: 'user' }, { active: true }), (value) => {
    type _ActiveUser = Expect<Equal<typeof value, { type: 'user'; id: string; active: true }>>
    return value.id
  })
  .with(P.intersection({ type: 'user' }, { active: false }), (value) => {
    type _InactiveUser = Expect<Equal<typeof value, { type: 'user'; id: string; active: false }>>
    return value.id
  })
  .with({ type: 'guest' }, () => 'guest')
  .exhaustive()

type _LabelType = Expect<Equal<typeof _label, string>>

const _selected = match(event)
  .with(P.intersection({ type: 'user', id: P.select('id') }, { active: true }), (captures) => {
    type _Selected = Expect<Equal<typeof captures, { id: string }>>
    return captures.id
  })
  .otherwise(() => 'none')

type _SelectedType = Expect<Equal<typeof _selected, string>>

// Anonymous union selection inside P.intersection must not collapse to never
type UnionBranch = { kind: 'a'; value: string; active: true } | { kind: 'b'; value: number; active: true }
declare const unionBranch: UnionBranch
const _anonIntersection = match(unionBranch)
  .with(P.intersection({ value: P.select() }, { active: true }), (selected) => {
    type _AnonSelected = Expect<Equal<typeof selected, string | number>>
    return selected
  })
  .exhaustive()
type _AnonIntersectionType = Expect<Equal<typeof _anonIntersection, string | number>>

// P.union with alternative captures inside P.intersection preserves union payload
const _unionInIntersection = match(unionBranch)
  .with(
    P.intersection(
      P.union({ kind: 'a', value: P.select('text', P.string) }, { kind: 'b', value: P.select('num', P.number) }),
      { active: true },
    ),
    (payload) => {
      type _Payload = Expect<Equal<typeof payload, { text: string } | { num: number }>>
      return 'text' in payload ? payload.text : String(payload.num)
    },
  )
  .exhaustive()
type _UnionInIntersectionType = Expect<Equal<typeof _unionInIntersection, string>>

// Function call signatures and private class fields survive InferPattern<IntersectionPattern<...>>
class SecretBox {
  private readonly secret = 1
  readonly tag = 'box'
  read() {
    return this.secret
  }
}
const _boxAndTag = P.intersection(P.instanceOf(SecretBox), { tag: 'box' as const })
type _BoxInferred = InferPattern<typeof _boxAndTag>
declare const _boxVal: _BoxInferred
const _boxRead: number = _boxVal.read()
void _boxRead

const isCallable = (value: unknown): value is (x: number) => string => typeof value === 'function'
const _fnAndTag = P.intersection(P.when(isCallable), { label: P.string })
type _FnInferred = InferPattern<typeof _fnAndTag>
declare const fnVal: _FnInferred
const _fnCall: string = fnVal(1)
const _fnLabel: string = fnVal.label
void _fnCall
void _fnLabel

// Unknown-length intersection tuples must NOT falsely claim exhaustive coverage
declare const dynamicPatterns: readonly [{ readonly type: 'user' }] | readonly [{ readonly type: 'guest' }]
declare const unknownLengthIntersection: IntersectionPattern<readonly unknown[]>
const _nonExhaustiveDynamic = match(event).with(unknownLengthIntersection, () => 'hit')
// @ts-expect-error unknown-length intersection pattern cannot prove exhaustiveness
_nonExhaustiveDynamic.exhaustive()
void dynamicPatterns

// Sibling P.optional(...) without P.select() must NOT widen required anonymous P.select() to | undefined
declare const userWithOptionalNote: { id: string; note?: string }
const _siblingOptId = match(userWithOptionalNote)
  .with({ id: P.select(), note: P.optional(P.string) }, (selected) => {
    type _MustBeString = Expect<Equal<typeof selected, string>>
    return selected
  })
  .exhaustive()
type _SiblingOptId = Expect<Equal<typeof _siblingOptId, string>>

declare const tupleWithOptionalTail: readonly [string, number | undefined]
const _tupleOptHead = match(tupleWithOptionalTail)
  .with([P.select(), P.optional(P.number)], (selected) => {
    type _MustBeString = Expect<Equal<typeof selected, string>>
    return selected
  })
  .exhaustive()
type _TupleOptHead = Expect<Equal<typeof _tupleOptHead, string>>

// Disjoint-key P.union inside P.intersection narrows per union arm for both anonymous and named selections
type MixedDisjoint = { type: 'a'; id: string; active: true } | { type: 'a'; name: string; active: true }
declare const mixedDisjoint: MixedDisjoint

const _disjointAnon = match(mixedDisjoint)
  .with(P.intersection({ active: true }, P.union({ id: P.select() }, { name: P.select() })), (selected) => {
    type _MustBeString = Expect<Equal<typeof selected, string>>
    return selected
  })
  .exhaustive()
type _DisjointAnon = Expect<Equal<typeof _disjointAnon, string>>

const _disjointNamed = match(mixedDisjoint)
  .with(
    P.intersection({ active: true }, P.union({ id: P.select('k', P.string) }, { name: P.select('k', P.string) })),
    (selected) => {
      type _MustBeNamed = Expect<Equal<typeof selected, { k: string }>>
      return selected.k
    },
  )
  .exhaustive()
type _DisjointNamed = Expect<Equal<typeof _disjointNamed, string>>

// Mixed selecting / non-selecting union arms inside P.intersection match runtime payload union
type MixedOptionalSelect = { type: 'a'; id: string; active: true } | { type: 'b'; active: true }
declare const mixedOptSelect: MixedOptionalSelect
const _mixedOptSelect = match(mixedOptSelect)
  .with(P.intersection({ active: true }, P.union({ type: 'a', id: P.select() }, { type: 'b' })), (selected) => {
    type _MustMatchRuntime = Expect<Equal<typeof selected, string | { type: 'b'; active: true }>>
    return typeof selected === 'string' ? selected : selected.type
  })
  .exhaustive()
type _MixedOptSelect = Expect<Equal<typeof _mixedOptSelect, string>>

// Conflicting P.union(...) + sibling selections inside P.intersection are rejected at compile time
type PairObj = { a: string; b: number } | { a: number; b: number }
declare const pairObj: PairObj
match(pairObj)
  // @ts-expect-error union anonymous select cannot be mixed with sibling named select in P.intersection
  .with(P.intersection(P.union({ a: P.select() }, { a: P.number }), { b: P.select('b') }), () => 'bad')
  .otherwise(() => 'ok')

match(pairObj)
  // @ts-expect-error union anonymous select cannot be mixed with sibling anonymous select in P.intersection
  .with(P.intersection(P.union({ a: P.select() }, { a: P.number }), { b: P.select() }), () => 'bad')
  .otherwise(() => 'ok')

// Valid union named select + sibling named select remains accepted
const _validUnionAndSiblingNamed = match(pairObj)
  .with(P.intersection(P.union({ a: P.select('a', P.string) }, { a: P.number }), { b: P.select('b') }), (p) => p.b)
  .exhaustive()
type _ValidUnionAndSiblingNamed = Expect<Equal<typeof _validUnionAndSiblingNamed, number>>

// Nested mixed anonymous/named union inside object preserves both payload shapes (including multi-key named arms)
type WrappedMixed = {
  readonly box:
    | { readonly kind: 'a'; readonly v: string }
    | { readonly kind: 'b'; readonly x: number; readonly y: boolean }
}
declare const wrappedMixed: WrappedMixed
const _nestedMixed = match(wrappedMixed)
  .with(
    {
      box: P.union(
        { kind: 'a', v: P.select() },
        { kind: 'b', x: P.select('x', P.number), y: P.select('y', P.boolean) },
      ),
    },
    (payload) => {
      type _MustIncludeNamed = Expect<Equal<typeof payload, string | { x: number; y: boolean }>>
      return typeof payload === 'string' ? payload : `${String(payload.x)}:${String(payload.y)}`
    },
  )
  .exhaustive()
type _NestedMixed = Expect<Equal<typeof _nestedMixed, string>>

// Frozen P.tuple metadata is readonly even when given a mutable tuple variable
const mutableItems: [typeof P.string] = [P.string]
const readonlyTuplePattern = P.tuple(mutableItems)
// @ts-expect-error frozen tuple items must be readonly in the return type
readonlyTuplePattern.items[0] = P.string
