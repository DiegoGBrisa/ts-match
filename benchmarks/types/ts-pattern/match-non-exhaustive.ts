import { match } from 'ts-pattern'
import type { Event25 } from '../fixtures/unions.js'

declare const event: Event25

// Deliberately misses `e24`: `.exhaustive` becomes a `NonExhaustiveError` type, so the assignment fails.
export const result: () => number = match(event)
  .with({ type: 'e00' }, (value) => value.value)
  .with({ type: 'e01' }, (value) => value.value)
  .with({ type: 'e02' }, (value) => value.value)
  .with({ type: 'e03' }, (value) => value.value)
  .with({ type: 'e04' }, (value) => value.value)
  .with({ type: 'e05' }, (value) => value.value)
  .with({ type: 'e06' }, (value) => value.value)
  .with({ type: 'e07' }, (value) => value.value)
  .with({ type: 'e08' }, (value) => value.value)
  .with({ type: 'e09' }, (value) => value.value)
  .with({ type: 'e10' }, (value) => value.value)
  .with({ type: 'e11' }, (value) => value.value)
  .with({ type: 'e12' }, (value) => value.value)
  .with({ type: 'e13' }, (value) => value.value)
  .with({ type: 'e14' }, (value) => value.value)
  .with({ type: 'e15' }, (value) => value.value)
  .with({ type: 'e16' }, (value) => value.value)
  .with({ type: 'e17' }, (value) => value.value)
  .with({ type: 'e18' }, (value) => value.value)
  .with({ type: 'e19' }, (value) => value.value)
  .with({ type: 'e20' }, (value) => value.value)
  .with({ type: 'e21' }, (value) => value.value)
  .with({ type: 'e22' }, (value) => value.value)
  .with({ type: 'e23' }, (value) => value.value).exhaustive
