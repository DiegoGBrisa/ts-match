import { match } from '@openwaggle/ts-match'
import type { Event5 } from '../fixtures/unions.js'

declare const event: Event5

export const label: string = match(event)
  .with({ type: 'created' }, (value) => value.id)
  .with({ type: 'renamed' }, (value) => value.name)
  .with({ type: 'moved' }, (value) => value.to)
  .with({ type: 'archived' }, (value) => String(value.at))
  .with({ type: 'deleted' }, (value) => (value.hard ? 'gone' : value.id))
  .exhaustive()
