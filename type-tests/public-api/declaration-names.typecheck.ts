/**
 * The root exports name every type an inferred ts-match type prints, so a consumer with
 * `declaration: true` can export guards, patterns and builders (issue #55). The tarball
 * declaration-emit smoke (`type-tests/public-api/declaration-emit.typecheck.ts`) checks the emit itself.
 */
import * as root from '../../src/index.js'
import { isMatching, match, matchBy, P } from '../../src/index.js'
import type {
  EntryMapPattern,
  GuardedValue,
  HomogeneousMapPattern,
  PrimitivePattern,
  UnsetReturnType,
} from '../../src/index.js'
import type { SyncMatchBuilder, SyncMatchHandlerBuilder } from '../../src/match/index.js'
import type { SyncMatchByHandlerBuilder } from '../../src/match-by/index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type Event = { readonly type: 'a'; readonly n: number } | { readonly type: 'b'; readonly s: string }
type UserPattern = { readonly id: PrimitivePattern<string> }

const isUser: <TValue>(value: TValue) => value is GuardedValue<TValue, UserPattern> = isMatching({ id: P.string })

declare const candidate: { readonly id: string | number }
if (isUser(candidate) && isMatching({ id: P.string }, candidate)) {
  const _narrowed: GuardedValue<{ readonly id: string | number }, UserPattern> = candidate
  const _id: string = candidate.id
}

const _handler = match.handler<Event>()
type _handlerType = Expect<Equal<typeof _handler, SyncMatchHandlerBuilder<Event, Event, never, UnsetReturnType>>>

declare const event: Event
const _builder = match(event)
type _builderType = Expect<Equal<typeof _builder, SyncMatchBuilder<Event, Event, never, UnsetReturnType>>>

const _byHandler = matchBy.handler<Event>()('type')
type _byHandlerType = Expect<
  Equal<typeof _byHandler, SyncMatchByHandlerBuilder<Event, 'type', Event, never, UnsetReturnType>>
>

// `.returnType<unknown>()` is a real constraint, not the sentinel.
const _unknownReturn = match(event).returnType<unknown>()
type _unknownReturnType = Expect<Equal<typeof _unknownReturn, SyncMatchBuilder<Event, Event, never, unknown>>>

const _homogeneousMap = P.map(P.string, P.number)
type _homogeneousMapType = Expect<
  Equal<typeof _homogeneousMap, HomogeneousMapPattern<PrimitivePattern<string>, PrimitivePattern<number>>>
>

const _entryMap = P.map(['a', P.number])
type _entryMapType = Expect<
  Equal<typeof _entryMap, EntryMapPattern<readonly [readonly ['a', PrimitivePattern<number>]]>>
>

// `UnsetReturnType` is type-only: the root re-exports it with `export type`, so it has no runtime binding.
// @ts-expect-error UnsetReturnType cannot be used as a value
const _unsetValue = root.UnsetReturnType
