import { match, matchBy, P } from '@openwaggle/ts-match'
import type { Event5, PhasedEvent } from '../fixtures/unions.js'

declare const event: Promise<Event5>
declare const phased: Promise<PhasedEvent>

export const structural: Promise<string> = match
  .promise(event)
  .with({ type: 'created' }, async (value) => value.id)
  .with({ type: 'renamed', name: P.select() }, (name) => name)
  .with({ type: P.union('moved', 'archived') }, async (value) => value.id)
  .with({ type: 'deleted' }, (value) => value.id)
  .exhaustive()

export const dispatched: Promise<string> = matchBy.promise(event, 'type').cases({
  created: (value) => value.id,
  renamed: async (value) => value.name,
  moved: (value) => value.to,
  archived: async (value) => String(value.at),
  deleted: (value) => value.id,
})

export const nested: Promise<string> = matchBy
  .promise(phased, 'meta.phase')
  .with('queued', (value) => String(value.meta.position))
  .with('running', async (value) => String(value.meta.startedAt))
  .otherwise((value) => value.id)
