import { matchBy } from '@openwaggle/ts-match'
import type { Event25 } from '../fixtures/unions.js'

declare const event: Event25

export const result: number = matchBy(event, 'type').cases({
  e00: (value) => value.value,
  e01: (value) => value.value,
  e02: (value) => value.value,
  e03: (value) => value.value,
  e04: (value) => value.value,
  e05: (value) => value.value,
  e06: (value) => value.value,
  e07: (value) => value.value,
  e08: (value) => value.value,
  e09: (value) => value.value,
  e10: (value) => value.value,
  e11: (value) => value.value,
  e12: (value) => value.value,
  e13: (value) => value.value,
  e14: (value) => value.value,
  e15: (value) => value.value,
  e16: (value) => value.value,
  e17: (value) => value.value,
  e18: (value) => value.value,
  e19: (value) => value.value,
  e20: (value) => value.value,
  e21: (value) => value.value,
  e22: (value) => value.value,
  e23: (value) => value.value,
  e24: (value) => value.value,
})
