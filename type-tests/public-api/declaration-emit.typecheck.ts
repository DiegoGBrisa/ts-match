/**
 * Declaration-emit fixture (issue #55). `scripts/smoke-tarball.ts` compiles this file with
 * `declaration: true` in a project that installs the packed tarball, so every inferred type
 * below must be nameable through the package's `exports` (no TS2883 or TS2527). Export the
 * result of each public function and each unfinished builder; add a line when a new public
 * function or builder lands.
 */
import { assertMatching, group, isMatching, match, matchBy, P } from '@openwaggle/ts-match'
import * as patterns from '@openwaggle/ts-match/patterns'

type Event = { type: 'a'; n: number } | { type: 'b'; s: string }
type Payload = {
  id: string | number
  tags: readonly string[] | null
  nested: { kind: 'a' | 'b'; at: Date | string }
}

// isMatching and assertMatching: generic guards keep GuardedValue<TValue, TPattern> deferred.
export const isUser = isMatching({ id: P.string })
export const isUserList = isMatching(P.array({ id: P.string }))
export const isEvent = isMatching(P.union({ type: 'a' }, { type: 'b', s: P.string }))
export const isStringMap = isMatching(P.map(P.string, P.number))
export const isPair = isMatching(P.tuple([P.string, P.number]))
export const isRecord = isMatching(P.record(P.string, P.number))
export const isExactUser = isMatching(P.exact({ id: P.string }))
export const isPositive = isMatching(P.when((value: number) => value > 0))
export const isSelected = isMatching({ id: P.select() })
export const isUserValue = (value: unknown) => isMatching({ id: P.string }, value)
export function assertUser(value: unknown) {
  assertMatching({ id: P.string }, value)
  return value
}
export function assertGeneric<TValue>(value: TValue) {
  assertMatching({ id: P.string }, value)
  return value
}
export const narrowObject = (value: Payload) =>
  isMatching({ id: P.string, nested: { kind: 'a' } }, value) ? value : null
export const narrowArray = (value: Payload) => (isMatching({ tags: P.array(P.string) }, value) ? value : null)
export const narrowOptional = (value: { a?: string | number }) =>
  isMatching({ a: P.optional(P.string) }, value) ? value : null
export const narrowMap = (value: Map<string, string | number>) =>
  isMatching(P.map(P.string, P.string), value) ? value : null
export const narrowSet = (value: Set<string | number>) => (isMatching(P.set(P.string), value) ? value : null)
export const narrowAssert = (value: Payload) => {
  assertMatching({ id: P.string, nested: { at: P.date } }, value)
  return value
}
export const filterUsers = (values: readonly Payload[]) => values.filter(isMatching({ id: P.string }))

// Unfinished and finished builders: their default TExpected is the UnsetReturnType sentinel.
export const handler = match.handler<Event>()
export const handlerStage = match.handler<Event>().with({ type: 'a' }, () => 1)
export const handlerReturnType = match.handler<Event>().returnType<number>()
export const handlerDone = match
  .handler<Event>()
  .with({ type: 'a' }, () => 1)
  .otherwise(() => 2)
export const matchStart = (event: Event) => match(event)
export const matchStage = (event: Event) => match(event).with({ type: 'a' }, () => 1)
export const matchPromise = (event: Promise<Event>) => match.promise(event)
export const matchPromiseStage = (event: Promise<Event>) => match.promise(event).with({ type: 'a' }, () => 1)
export const matchByFactory = matchBy.handler<Event>()
export const matchByHandler = matchBy.handler<Event>()('type')
export const matchByHandlerStage = matchBy
  .handler<Event>()('type')
  .with('a', (value) => value.n)
export const matchByStart = (event: Event) => matchBy(event, 'type')
export const matchByStage = (event: Event) => matchBy(event, 'type').with('a', (value) => value.n)
export const matchByReturnType = (event: Event) => matchBy(event, 'type').returnType<number>()
export const matchByPromise = (event: Promise<Event>) => matchBy.promise(event, 'type')
export const matchByPromiseStage = (event: Promise<Event>) =>
  matchBy.promise(event, 'type').with('a', (value) => value.n)
export const groupEntry = group('a', (value: { n: number }) => value.n)

// P and the pattern each P helper returns.
export const p = P
export const patternsModule = patterns
export const wildcard = P._
export const regex = P.regex(/a/)
export const temporal = P.temporal
export const literal = P.literal('a')
export const union = P.union('a', P.number)
export const intersection = P.intersection({ a: P.string }, { b: P.number })
export const exclude = P.exclude(P.string)
export const optional = P.optional(P.string)
export const array = P.array(P.string)
export const nonEmptyArray = P.nonEmptyArray(P.string)
export const map = P.map(P.string, P.number)
export const mapEntries = P.map(['a', P.number], ['b', P.string])
export const set = P.set(P.string)
export const setValues = P.set('a', 'b')
export const tuple = P.tuple([P.string, P.number])
export const rest = P.rest(P.string)
export const exact = P.exact({ a: P.string })
export const when = P.when((value: unknown): value is string => typeof value === 'string')
export const instanceOf = P.instanceOf(Date)
export const select = P.select()
export const selectNamed = P.select('x', P.string)
export const collect = P.collect('x', P.string)
export const record = P.record(P.string, P.number)
export const nonEmptyRecord = P.nonEmptyRecord(P.string, P.number)
