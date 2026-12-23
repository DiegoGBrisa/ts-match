// Type tests for members whose discriminant is itself a union (issue #43).
// Handling such a member's tags in separate branches narrows it tag by tag, so
// the member drops out of the remaining union once every tag has been handled.
import { matchBy } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type SplitTagState = { readonly status: 'ready' } | { readonly status: 'live' | 'loading'; readonly message?: string }
type BusyState = Extract<SplitTagState, { readonly status: 'live' | 'loading' }>

declare const splitTagState: SplitTagState
declare function takesSplitTagState(state: SplitTagState): number

// The chain from the issue.
const _splitTagWith = matchBy(splitTagState, 'status')
  .with('ready', () => 0)
  .with('loading', (value) => {
    type _value = Expect<Equal<typeof value, { status: 'loading'; readonly message?: string }>>
    return value.status
  })
  .with('live', (value) => {
    type _value = Expect<Equal<typeof value, { status: 'live'; readonly message?: string }>>
    return value.status
  })
  .exhaustive()
type _splitTagWith = Expect<Equal<typeof _splitTagWith, 0 | 'loading' | 'live'>>

// The remaining value keeps the user's member type, narrowed to the tags left.
const _splitTagRemaining = matchBy(splitTagState, 'status')
  .with('loading', () => 1)
  .otherwise((value) => {
    type _value = Expect<Equal<typeof value, { readonly status: 'ready' } | (BusyState & { readonly status: 'live' })>>
    type _status = Expect<Equal<typeof value.status, 'ready' | 'live'>>
    // @ts-expect-error the narrowed member keeps its readonly modifier
    value.status = 'live'
    return takesSplitTagState(value)
  })
type _splitTagRemaining = Expect<Equal<typeof _splitTagRemaining, number>>

// @ts-expect-error 'live' is still unhandled
matchBy(splitTagState, 'status')
  .with('ready', () => 0)
  .with('loading', () => 1)
  .exhaustive()

matchBy(splitTagState, 'status')
  .with('loading', () => 1)
  // @ts-expect-error 'loading' was already handled
  .with('loading', () => 2)

// .cases(...) after a split .with only asks for the tags that are left.
const _splitTagCases = matchBy(splitTagState, 'status')
  .with('loading', () => 1)
  .cases({ ready: () => 0, live: () => 2 })
type _splitTagCases = Expect<Equal<typeof _splitTagCases, number>>

matchBy(splitTagState, 'status')
  .with('loading', () => 1)
  // @ts-expect-error 'loading' was already handled, so it is an extra key
  .cases({ ready: () => 0, live: () => 2, loading: () => 3 })

const _splitTagPartialMap = matchBy(splitTagState, 'status')
  .partial({ loading: () => 1 })
  .partial({ live: () => 2, ready: () => 0 })
  .exhaustive()
type _splitTagPartialMap = Expect<Equal<typeof _splitTagPartialMap, number>>

const _splitTagPartialEntries = matchBy(splitTagState, 'status')
  .partial([['loading', () => 1]])
  .partial((group) => [group('live', () => 2)])
  .with('ready', () => 0)
  .exhaustive()
type _splitTagPartialEntries = Expect<Equal<typeof _splitTagPartialEntries, number>>

const _splitTagReturnType = matchBy(splitTagState, 'status')
  .returnType<string>()
  .with('loading', () => 'loading')
  .with('live', 'ready', (value) => value.status)
  .exhaustive()
type _splitTagReturnType = Expect<Equal<typeof _splitTagReturnType, string>>

// Handler and promise builders.
const compiledSplitTag = matchBy
  .handler<SplitTagState>()('status')
  .with('ready', () => 0)
  .with('loading', () => 1)
  .with('live', () => 2)
  .exhaustive()
type _compiledSplitTag = Expect<Equal<typeof compiledSplitTag, (value: SplitTagState) => 0 | 1 | 2>>
void compiledSplitTag

const compiledSplitTagOtherwise = matchBy
  .handler<SplitTagState>()('status')
  .with('loading', () => 1)
  .otherwise((value) => takesSplitTagState(value))
void compiledSplitTagOtherwise

const _splitTagPromise = matchBy
  .promise(Promise.resolve(splitTagState), 'status')
  .with('ready', () => 0)
  .with('loading', () => 1)
  .with('live', () => 2)
  .exhaustive()
type _splitTagPromise = Expect<Equal<typeof _splitTagPromise, Promise<0 | 1 | 2>>>

const _splitTagPromiseOtherwise = matchBy
  .promise(Promise.resolve(splitTagState), 'status')
  .with('loading', () => 1)
  .otherwise((value) => takesSplitTagState(value))
type _splitTagPromiseOtherwise = Expect<Equal<typeof _splitTagPromiseOtherwise, Promise<number>>>

// Type guards written against the original member still narrow after a split .with.
const isBusy = (value: SplitTagState): value is BusyState => value.status !== 'ready'

const _splitTagGuard = matchBy(splitTagState, 'status')
  .with('ready', () => 0)
  .with('loading', () => 1)
  .when(isBusy, (value) => {
    type _value = Expect<Equal<typeof value, BusyState & { readonly status: 'live' }>>
    return value.message
  })
  .exhaustive()
type _splitTagGuard = Expect<Equal<typeof _splitTagGuard, 0 | 1 | string | undefined>>

const compiledSplitTagGuard = matchBy
  .handler<SplitTagState>()('status')
  .with('loading', () => 1)
  .when(isBusy, () => 2)
  .with('ready', () => 0)
  .exhaustive()
void compiledSplitTagGuard

const _splitTagPromiseGuard = matchBy
  .promise(splitTagState, 'status')
  .with('loading', () => 1)
  .when(isBusy, () => 2)
  .with('ready', () => 0)
  .exhaustive()
type _splitTagPromiseGuard = Expect<Equal<typeof _splitTagPromiseGuard, Promise<0 | 1 | 2>>>

// Class members keep their nominal identity and #private fields.
class LiveSession {
  readonly #secret = 1
  constructor(readonly status: 'live' | 'loading') {}
  get secret(): number {
    return this.#secret
  }
}
type SessionState = { readonly status: 'ready' } | LiveSession
declare const sessionState: SessionState
declare function takesSessionState(state: SessionState): number
const isLiveSession = (value: SessionState): value is LiveSession => value instanceof LiveSession

matchBy(sessionState, 'status')
  .with('loading', () => 1)
  .otherwise((value) => takesSessionState(value))

matchBy(sessionState, 'status')
  .with('ready', () => 0)
  .with('loading', () => 1)
  .when(isLiveSession, (value) => {
    const session: LiveSession = value
    return session.secret
  })
  .exhaustive()

// Optional discriminants keep their optional modifier (exactOptionalPropertyTypes).
type OptionalTagState = { readonly kind?: 'a' | 'b'; readonly count: number } | { readonly kind: 'c' }
declare const optionalTagState: OptionalTagState
declare function takesOptionalTagState(state: OptionalTagState): number

matchBy(optionalTagState, 'kind')
  .with('a', () => 1)
  .otherwise((value) => takesOptionalTagState(value))

matchBy(optionalTagState, 'kind')
  .with('a', () => 1)
  .with('b', () => 2)
  .with('c', () => 3)
  .with(undefined, (value) => value.count)
  .exhaustive()

// @ts-expect-error handling undefined does not handle 'b'
matchBy(optionalTagState, 'kind')
  .with('a', () => 1)
  .with(undefined, () => 2)
  .with('c', () => 3)
  .exhaustive()

// @ts-expect-error handling undefined does not handle 'a' or 'b'
matchBy(optionalTagState, 'kind')
  .with(undefined, () => 2)
  .with('c', () => 3)
  .exhaustive()

// Nullable intermediate path segments keep `null` and `undefined` until `undefined` is handled.
type NullableMetaState =
  | { readonly meta?: { readonly phase: 'x' | 'y' } | null }
  | { readonly meta: { readonly phase: 'z' } }
declare const nullableMetaState: NullableMetaState
declare function takesNullableMetaState(state: NullableMetaState): number

matchBy(nullableMetaState, 'meta.phase')
  .with('x', () => 1)
  .otherwise((value) => takesNullableMetaState(value))

matchBy(nullableMetaState, 'meta.phase')
  .with(undefined, () => 0)
  .with('x', () => 1)
  .otherwise((value) => {
    type _phase = Expect<Equal<typeof value.meta.phase, 'y' | 'z'>>
    return takesNullableMetaState(value)
  })

matchBy(nullableMetaState, 'meta.phase')
  .with('x', () => 1)
  .with('y', () => 2)
  .with('z', () => 3)
  .with(undefined, () => 0)
  .exhaustive()

// @ts-expect-error a missing or null meta (undefined phase) is still unhandled
matchBy(nullableMetaState, 'meta.phase')
  .with('x', () => 1)
  .with('y', () => 2)
  .with('z', () => 3)
  .exhaustive()

// Nested dot paths, tuple paths and tuple values.
type NestedSplitTagState =
  | { readonly meta: { readonly phase: 'idle' } }
  | { readonly meta: { readonly phase: 'start' | 'end'; readonly at: number } }
declare const nestedSplitTagState: NestedSplitTagState

const _nestedSplitTag = matchBy(nestedSplitTagState, 'meta.phase')
  .with('idle', () => 0)
  .with('start', () => 1)
  .with('end', (value) => {
    type _value = Expect<Equal<typeof value, { meta: { phase: 'end'; readonly at: number } }>>
    return value.meta.phase
  })
  .exhaustive()
type _nestedSplitTag = Expect<Equal<typeof _nestedSplitTag, 0 | 1 | 'end'>>

const _tupleSplitTag = matchBy(nestedSplitTagState, ['meta', 'phase'])
  .with('start', () => 1)
  .with('idle', 'end', () => 2)
  .exhaustive()
type _tupleSplitTag = Expect<Equal<typeof _tupleSplitTag, 1 | 2>>

declare const intermediateUnion: { readonly meta: { readonly phase: 'a' } | { readonly phase: 'b' | 'c' } }
matchBy(intermediateUnion, 'meta.phase')
  .with('b', () => 1)
  .with('a', () => 2)
  .with('c', () => 3)
  .exhaustive()

declare const tupleValue: readonly ['ok', number] | readonly ['fail' | 'error', string]
matchBy(tupleValue, [0])
  .with('fail', () => 1)
  .with('error', () => 2)
  .with('ok', () => 3)
  .exhaustive()

// Boolean, numeric and symbol tags.
declare const booleanTag: { readonly ok: boolean; readonly count: number } | { readonly ok: 'unknown' }
matchBy(booleanTag, 'ok')
  .with(true, () => 1)
  .with(false, () => 2)
  .with('unknown', () => 3)
  .exhaustive()

declare const numericTag: { readonly code: 200 | 201 } | { readonly code: 404 }
matchBy(numericTag, 'code')
  .with(200, () => 1)
  .with(201, () => 2)
  .with(404, () => 3)
  .exhaustive()

// Numeric keys in an object-map .partial cover their numeric tags.
matchBy(numericTag, 'code')
  .partial({ 200: () => 1 })
  .partial({ 201: () => 2, 404: () => 3 })
  .exhaustive()

declare const symbolA: unique symbol
declare const symbolB: unique symbol
declare const symbolTag: { readonly key: typeof symbolA | typeof symbolB } | { readonly key: 'other' }
matchBy(symbolTag, 'key')
  .with(symbolA, () => 1)
  .with(symbolB, () => 2)
  .with('other', () => 3)
  .exhaustive()

// A broad string tag cannot be narrowed, so the member stays.
declare const broadTag: { readonly type: string }
// @ts-expect-error a broad string tag can never be exhausted
matchBy(broadTag, 'type')
  .with('a', () => 1)
  .exhaustive()
