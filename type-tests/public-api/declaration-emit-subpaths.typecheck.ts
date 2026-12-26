/**
 * Declaration-emit fixture for a consumer that imports only subpaths (issue #55). The types it
 * prints (`GuardedValue`, `UnsetReturnType`, `HomogeneousMapPattern`) are exported from the root,
 * which tsc finds through the package's `exports` even when the consumer never imports it.
 * `scripts/smoke-tarball.ts` compiles this file with `declaration: true` against the tarball.
 */
import { assertMatching, isMatching } from '@openwaggle/ts-match/assertions'
import { group } from '@openwaggle/ts-match/group'
import { match } from '@openwaggle/ts-match/match'
import { matchBy } from '@openwaggle/ts-match/match-by'
import { P } from '@openwaggle/ts-match/patterns'

type Event = { type: 'a'; n: number } | { type: 'b'; s: string }

export const isUser = isMatching({ id: P.string })
export function assertGeneric<TValue>(value: TValue) {
  assertMatching({ id: P.string }, value)
  return value
}
export const handler = match.handler<Event>()
export const matchStart = (event: Event) => match(event)
export const matchPromise = (event: Promise<Event>) => match.promise(event)
export const matchByHandler = matchBy.handler<Event>()('type')
export const matchByStart = (event: Event) => matchBy(event, 'type')
export const matchByPromise = (event: Promise<Event>) => matchBy.promise(event, 'type')
export const groupEntry = group('a', (value: { n: number }) => value.n)
export const map = P.map(P.string, P.number)
export const mapEntries = P.map(['a', P.number])
