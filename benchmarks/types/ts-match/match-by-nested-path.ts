import { matchBy } from '@openwaggle/ts-match'
import type { PhasedEvent } from '../fixtures/unions.js'

declare const event: PhasedEvent

export const fluent: string = matchBy(event, 'meta.phase')
  .with('queued', (value) => String(value.meta.position))
  .with('running', (value) => String(value.meta.startedAt))
  .with('paused', (value) => value.meta.reason)
  .with('failed', (value) => value.meta.error)
  .with('done', (value) => String(value.meta.result))
  .with('cancelled', (value) => value.meta.by)
  .exhaustive()

export const mapped: string = matchBy(event, 'meta.phase').cases({
  queued: (value) => String(value.meta.position),
  running: (value) => String(value.meta.startedAt),
  paused: (value) => value.meta.reason,
  failed: (value) => value.meta.error,
  done: (value) => String(value.meta.result),
  cancelled: (value) => value.meta.by,
})
