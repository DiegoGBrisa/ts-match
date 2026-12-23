// Type tests for type-guard `.when(...)` after branches that narrowed a member
// whose discriminant is a union (issue #43).
import { matchBy } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type SplitTagState = { readonly status: 'ready' } | { readonly status: 'live' | 'loading'; readonly message?: string }
type BusyState = Extract<SplitTagState, { readonly status: 'live' | 'loading' }>

declare const splitTagState: SplitTagState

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

// A guard narrower than the original member intersects with the narrowed member.
declare function hasMessage(
  value: SplitTagState,
): value is { readonly status: 'live' | 'loading'; readonly message: string }

matchBy(splitTagState, 'status')
  .with('loading', () => 1)
  .when(hasMessage, (value) => {
    type _status = Expect<Equal<typeof value.status, 'live'>>
    return value.message.length
  })
  .otherwise(() => 0)

// Guards that are not about the original union keep using the boolean overload:
// they remove nothing and their handler receives the remaining union.
type ErrorState = SplitTagState | { readonly status: 'error'; readonly error: Error }
declare const errorState: ErrorState
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const hasError = (value: unknown): value is { readonly error: Error } => isRecord(value) && 'error' in value

matchBy(errorState, 'status')
  .when(isRecord, () => 1)
  .with('ready', () => 2)
  .otherwise(() => 3)

matchBy(errorState, 'status')
  .when(hasError, (value) => {
    type _value = Expect<Equal<typeof value, ErrorState>>
    return value.status
  })
  .with('error', () => 2)
  .otherwise(() => 3)

// An inline guard is contextually typed with the narrowed remaining value, so a
// guard against the original union annotates its parameter (or uses typeof).
matchBy(errorState, 'status')
  .with('loading', () => 0)
  .when(
    (value: ErrorState): value is Extract<ErrorState, { readonly status: 'live' | 'loading' }> =>
      value.status === 'live',
    () => 1,
  )
  .with('ready', () => 2)
  .with('error', () => 3)
  .exhaustive()

matchBy(errorState, 'status')
  .with('loading', () => 0)
  .when(
    (value): value is Extract<typeof value, { readonly status: 'live' }> => value.status === 'live',
    () => 1,
  )
  .with('ready', () => 2)
  .with('error', () => 3)
  .exhaustive()

// A guard whose type includes a remaining member unchanged still narrows.
type ReadyWithCount = { readonly status: 'ready'; readonly count: number }
type CountedState = ReadyWithCount | BusyState
type GoneState = CountedState | { readonly status: 'gone' }
declare const countedState: CountedState
declare const goneState: GoneState
const isCounted = (value: CountedState): value is ReadyWithCount | BusyState =>
  value.status !== 'ready' || value.count >= 0
const isNotGone = (value: GoneState): value is CountedState => value.status !== 'gone'

matchBy(countedState, 'status')
  .with('loading', () => 1)
  .when(isCounted, () => 2)
  .exhaustive()

matchBy(goneState, 'status')
  .with('loading', () => 1)
  .when(isNotGone, (value) => {
    type _value = Expect<Equal<typeof value, ReadyWithCount | (BusyState & { readonly status: 'live' })>>
    return value.status.length
  })
  .with('gone', () => 3)
  .exhaustive()

const compiledNotGone = matchBy
  .handler<GoneState>()('status')
  .with('loading', () => 1)
  .when(isNotGone, () => 2)
  .with('gone', () => 3)
  .exhaustive()
void compiledNotGone

const _promiseNotGone = matchBy
  .promise(goneState, 'status')
  .with('loading', () => 1)
  .when(isNotGone, () => 2)
  .with('gone', () => 3)
  .exhaustive()
type _promiseNotGone = Expect<Equal<typeof _promiseNotGone, Promise<1 | 2 | 3>>>

// A guard for a member that an earlier branch already handled keeps using the
// boolean overload, so its handler receives the remaining union, not never.
const isReady = (value: SplitTagState): value is Extract<SplitTagState, { readonly status: 'ready' }> =>
  value.status === 'ready'

matchBy(splitTagState, 'status')
  .with('ready', () => 0)
  .when(isReady, (value) => value.status)
  .otherwise(() => 3)
