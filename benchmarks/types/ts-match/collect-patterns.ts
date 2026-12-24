import { match, P } from '@openwaggle/ts-match'

type FeedItem =
  | { readonly type: 'user'; readonly id: string; readonly tags: readonly string[] }
  | { readonly type: 'metric'; readonly name: string; readonly value: number }
  | { readonly type: 'note'; readonly text: string }

declare const feed: readonly FeedItem[]
declare const settings: ReadonlyMap<string, unknown>

export const collected = match(feed)
  .with(
    P.array(
      P.union(
        { type: 'user', id: P.collect('userIds', P.string), tags: P.array(P.collect('tags', P.string)) },
        { type: 'metric', name: P.collect('metricNames', P.string), value: P.collect('values', P.number) },
        { type: 'note', text: P.collect('notes', P.string) },
      ),
    ),
    ({ userIds, tags, metricNames, values, notes }) => ({ userIds, tags, metricNames, values, notes }),
  )
  .otherwise(() => undefined)

export const required = match(settings)
  .with(P.map(['id', P.collect('values', P.string)], ['count', P.collect('values', P.number)]), ({ values }) => values)
  .otherwise(() => [])
