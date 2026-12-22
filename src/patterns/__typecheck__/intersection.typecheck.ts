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
