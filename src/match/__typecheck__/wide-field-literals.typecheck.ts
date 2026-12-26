// Type tests for literal patterns on wider fields (issue #49).
// A literal such as `404` on a `number` field matches one value, so the branch
// must not remove the member from the remaining union: `.exhaustive()` keeps
// reporting it until a later branch covers the whole field.
import { match } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type Response = { status: 'error'; code: number } | { status: 'loading' }
type ErrorResponse = Extract<Response, { status: 'error' }>
declare const response: Response

// The chain from the issue: a literal on a number field.
// @ts-expect-error not exhaustive: code 500 is not handled
match(response)
  .with({ status: 'error', code: 404 }, () => 'not found')
  .with({ status: 'loading' }, () => 'loading')
  .exhaustive()

// A later branch for the whole member makes the chain exhaustive.
const _numberFixed = match(response)
  .with({ status: 'error', code: 404 }, (value) => {
    type _value = Expect<Equal<typeof value, { status: 'error'; code: 404 }>>
    return value.code
  })
  .with({ status: 'loading' }, () => 'loading')
  .with({ status: 'error' }, (value) => {
    type _value = Expect<Equal<typeof value, ErrorResponse>>
    return value.code
  })
  .exhaustive()
type _numberFixed = Expect<Equal<typeof _numberFixed, number | 'loading'>>

// Several literal patterns in one branch still leave the other codes.
// @ts-expect-error not exhaustive: codes other than 404 and 500 are not handled
match(response)
  .with({ status: 'error', code: 404 }, { status: 'error', code: 500 }, () => 'known')
  .with({ status: 'loading' }, () => 'loading')
  .exhaustive()

const _multiFixed = match(response)
  .with({ status: 'error', code: 404 }, { status: 'error', code: 500 }, (value) => {
    type _value = Expect<Equal<typeof value, { status: 'error'; code: 404 } | { status: 'error'; code: 500 }>>
    return value.code
  })
  .with({ status: 'loading' }, () => 'loading')
  .with({ status: 'error' }, () => 'error')
  .exhaustive()
type _multiFixed = Expect<Equal<typeof _multiFixed, 404 | 500 | 'loading' | 'error'>>

// A literal on a string field.
type Named = { kind: 'user'; name: string } | { kind: 'guest' }
declare const named: Named

// @ts-expect-error not exhaustive: names other than 'root' are not handled
match(named)
  .with({ kind: 'user', name: 'root' }, () => 'root')
  .with({ kind: 'guest' }, () => 'guest')
  .exhaustive()

const _stringFixed = match(named)
  .with({ kind: 'user', name: 'root' }, (value) => {
    type _value = Expect<Equal<typeof value, { kind: 'user'; name: 'root' }>>
    return value.name
  })
  .with({ kind: 'guest' }, () => 'guest')
  .with({ kind: 'user' }, (value) => value.name)
  .exhaustive()
type _stringFixed = Expect<Equal<typeof _stringFixed, string>>

// A literal on a nested number field.
type Nested = { kind: 'failed'; error: { code: number } } | { kind: 'done' }
declare const nested: Nested

// @ts-expect-error not exhaustive: other nested codes are not handled
match(nested)
  .with({ kind: 'failed', error: { code: 1 } }, () => 'one')
  .with({ kind: 'done' }, () => 'done')
  .exhaustive()

const _nestedFixed = match(nested)
  .with({ kind: 'failed', error: { code: 1 } }, (value) => {
    type _value = Expect<Equal<typeof value, { kind: 'failed'; error: { code: 1 } }>>
    return value.error.code
  })
  .with({ kind: 'done' }, () => 'done')
  .with({ kind: 'failed', error: { code: 2 } }, () => 'two')
  .with({ kind: 'failed' }, () => 'other')
  .exhaustive()
type _nestedFixed = Expect<Equal<typeof _nestedFixed, 1 | 'done' | 'two' | 'other'>>

// A literal on a boolean field still covers its literal, so both booleans exhaust it.
type Flagged = { kind: 'flag'; on: boolean } | { kind: 'none' }
declare const flagged: Flagged

const _booleanCovered = match(flagged)
  .with({ kind: 'flag', on: true }, () => 'on')
  .with({ kind: 'flag', on: false }, () => 'off')
  .with({ kind: 'none' }, () => 'none')
  .exhaustive()
type _booleanCovered = Expect<Equal<typeof _booleanCovered, 'on' | 'off' | 'none'>>

// Compiled handlers and promise builders infer the same pattern type.
// @ts-expect-error not exhaustive: code 500 is not handled
match
  .handler<Response>()
  .with({ status: 'error', code: 404 }, () => 'not found')
  .with({ status: 'loading' }, () => 'loading')
  .exhaustive()

export const handleResponse = match
  .handler<Response>()
  .with({ status: 'error', code: 404 }, () => 'not found')
  .with({ status: 'loading' }, () => 'loading')
  .with({ status: 'error' }, () => 'error')
  .exhaustive()
type _handleResponse = Expect<Equal<typeof handleResponse, (value: Response) => 'not found' | 'loading' | 'error'>>

// @ts-expect-error not exhaustive: code 500 is not handled
void match
  .promise(Promise.resolve(response))
  .with({ status: 'error', code: 404 }, () => 'not found')
  .with({ status: 'loading' }, () => 'loading')
  .exhaustive()

const _promiseFixed = match
  .promise(Promise.resolve(response))
  .with({ status: 'error', code: 404 }, () => 'not found')
  .with({ status: 'loading' }, () => 'loading')
  .with({ status: 'error' }, () => 'error')
  .exhaustive()
type _promiseFixed = Expect<Equal<typeof _promiseFixed, Promise<'not found' | 'loading' | 'error'>>>
