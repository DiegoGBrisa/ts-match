import { match, matchBy, P } from '@openwaggle/ts-match'
import type { Event25, Event5 } from '../fixtures/unions.js'

export const describe = match
  .handler<Event5>()
  .returnType<string>()
  .with({ type: 'renamed', name: P.select() }, (name) => name)
  .with({ type: P.union('created', 'moved') }, (value) => value.id)
  .with({ type: 'archived' }, (value) => String(value.at))
  .with({ type: 'deleted' }, (value) => value.id)
  .exhaustive()

export const route = matchBy
  .handler<Event5>()('type')
  .cases({
    created: (value) => value.id,
    renamed: (value) => value.name,
    moved: (value) => value.to,
    archived: (value) => String(value.at),
    deleted: (value) => value.id,
  })

export const score = matchBy
  .handler<Event25>()('type')
  .with('e00', (value) => value.value)
  .with('e01', (value) => value.value + value.value)
  .otherwise((value) => value.value)

declare const events: readonly Event5[]

export const labels: readonly string[] = events.map(describe).concat(events.map(route))
