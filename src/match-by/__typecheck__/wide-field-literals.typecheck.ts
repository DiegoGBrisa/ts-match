// Type tests for literal tags on wider paths (issue #49).
// A literal tag such as `404` on a `number` path matches one value, so the
// branch must not remove the member from the remaining union: `.exhaustive()`
// keeps reporting it until a later branch covers the whole member. `matchBy` was
// already sound here; these tests keep it that way next to the `match` fix.
import { matchBy } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

// A literal tag on a number path.
type Coded = { kind: 'http'; code: number } | { kind: 'none'; code: 'none' }
type HttpCoded = Extract<Coded, { kind: 'http' }>
declare const coded: Coded
const isHttp = (value: Coded): value is HttpCoded => value.kind === 'http'

// @ts-expect-error not exhaustive: codes other than 404 are not handled
matchBy(coded, 'code')
  .with(404, () => 'not found')
  .with('none', () => 'none')
  .exhaustive()

const _numberFixed = matchBy(coded, 'code')
  .with(404, () => 'not found')
  .with('none', () => 'none')
  .when(isHttp, (value) => {
    type _value = Expect<Equal<typeof value, HttpCoded>>
    return value.code
  })
  .exhaustive()
type _numberFixed = Expect<Equal<typeof _numberFixed, 'not found' | 'none' | number>>

// A literal tag on a string path.
type Named = { kind: 'user'; name: string } | { kind: 'guest'; name: 0 }
type UserNamed = Extract<Named, { kind: 'user' }>
declare const named: Named
const isUser = (value: Named): value is UserNamed => value.kind === 'user'

// @ts-expect-error not exhaustive: names other than 'root' are not handled
matchBy(named, 'name')
  .with('root', () => 'root')
  .with(0, () => 'guest')
  .exhaustive()

const _stringFixed = matchBy(named, 'name')
  .with('root', () => 'root')
  .with(0, () => 'guest')
  .when(isUser, (value) => value.name)
  .exhaustive()
type _stringFixed = Expect<Equal<typeof _stringFixed, string>>

// A literal tag on a nested number path, by dot path and by tuple path.
type Nested = { meta: { kind: 'failed'; code: number } } | { meta: { kind: 'done'; code: 'done' } }
type FailedNested = Extract<Nested, { meta: { kind: 'failed' } }>
declare const nested: Nested
const isFailed = (value: Nested): value is FailedNested => value.meta.kind === 'failed'

// @ts-expect-error not exhaustive: other nested codes are not handled
matchBy(nested, 'meta.code')
  .with(1, () => 'one')
  .with('done', () => 'done')
  .exhaustive()

// @ts-expect-error not exhaustive: other nested codes are not handled
matchBy(nested, ['meta', 'code'])
  .with(1, () => 'one')
  .with('done', () => 'done')
  .exhaustive()

const _nestedFixed = matchBy(nested, 'meta.code')
  .with(1, () => 'one')
  .with('done', () => 'done')
  .when(isFailed, () => 'other')
  .exhaustive()
type _nestedFixed = Expect<Equal<typeof _nestedFixed, 'one' | 'done' | 'other'>>
