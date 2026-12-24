import { match } from 'ts-pattern'
import type { PhasedEvent } from '../fixtures/unions.js'

declare const event: PhasedEvent

// ts-pattern has no path dispatch; a nested object pattern is the equivalent shape.
export const fluent: string = match(event)
  .with({ meta: { phase: 'queued' } }, (value) => String(value.meta.position))
  .with({ meta: { phase: 'running' } }, (value) => String(value.meta.startedAt))
  .with({ meta: { phase: 'paused' } }, (value) => value.meta.reason)
  .with({ meta: { phase: 'failed' } }, (value) => value.meta.error)
  .with({ meta: { phase: 'done' } }, (value) => String(value.meta.result))
  .with({ meta: { phase: 'cancelled' } }, (value) => value.meta.by)
  .exhaustive()

export const mapped: string = match(event)
  .with({ meta: { phase: 'queued' } }, (value) => String(value.meta.position))
  .with({ meta: { phase: 'running' } }, (value) => String(value.meta.startedAt))
  .with({ meta: { phase: 'paused' } }, (value) => value.meta.reason)
  .with({ meta: { phase: 'failed' } }, (value) => value.meta.error)
  .with({ meta: { phase: 'done' } }, (value) => String(value.meta.result))
  .with({ meta: { phase: 'cancelled' } }, (value) => value.meta.by)
  .exhaustive()
