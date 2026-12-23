import { assertMatching, match, P, PatternMismatchError } from '../../dist/index.js'
import { match as tsPatternMatch, P as TsPatternP } from 'ts-pattern'
import { EVENT_DELTA_VALUE, EVENT_START_VALUE, EVENT_STOP_VALUE } from '../benchmark-constants.js'
import { benchmarkEventAt as eventAt } from '../benchmark-event-fixtures.js'
import type { RuntimeScenario } from './harness.js'

const users: unknown = [
  { id: 'u1', score: EVENT_START_VALUE },
  { id: 'u2', score: EVENT_DELTA_VALUE },
  { id: 'u3', score: EVENT_STOP_VALUE },
]
const config: unknown = { name: 'service', retries: EVENT_STOP_VALUE, mode: 'safe' }
const brokenConfig: unknown = { name: 'service', retries: 'three', mode: 'safe' }
const configPattern = { name: P.string, retries: P.number, mode: P.union('fast', 'safe') }

function nativeUserIds(value: unknown) {
  if (!Array.isArray(value)) return 0
  const ids: string[] = []
  for (const item of value) {
    const id: unknown = typeof item === 'object' && item !== null ? Reflect.get(item, 'id') : undefined
    if (typeof id !== 'string') return 0
    ids.push(id)
  }
  return ids.length
}

function isNativeConfig(value: unknown) {
  if (typeof value !== 'object' || value === null) return false
  const mode: unknown = Reflect.get(value, 'mode')
  return (
    typeof Reflect.get(value, 'name') === 'string' &&
    typeof Reflect.get(value, 'retries') === 'number' &&
    (mode === 'fast' || mode === 'safe')
  )
}

export const captureScenarios: readonly RuntimeScenario[] = [
  {
    name: 'anonymous select',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = eventAt(index)
        total += event.type === 'delta' ? event.value : 0
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += match(eventAt(index))
          .with({ type: 'delta', value: P.select() }, (value) => value)
          .otherwise(() => 0)
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(eventAt(index))
          .with({ type: 'delta', value: TsPatternP.select() }, (value) => value)
          .otherwise(() => 0)
      }
      return total
    },
  },
  {
    name: 'named selects',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = eventAt(index)
        const selection = { type: event.type, phase: event.meta.phase, value: event.value }
        total += selection.value + selection.type.length + selection.phase.length
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += match(eventAt(index))
          .with(
            { type: P.select('type'), meta: { phase: P.select('phase') }, value: P.select('value') },
            ({ type, phase, value }) => value + type.length + phase.length,
          )
          .exhaustive()
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(eventAt(index))
          .with(
            {
              type: TsPatternP.select('type'),
              meta: { phase: TsPatternP.select('phase') },
              value: TsPatternP.select('value'),
            },
            ({ type, phase, value }) => value + type.length + phase.length,
          )
          .exhaustive()
      }
      return total
    },
  },
  {
    name: 'array collect',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) total += nativeUserIds(users)
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += match(users)
          .with(P.array({ id: P.collect('ids', P.string) }), ({ ids }) => ids.length)
          .otherwise(() => 0)
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(users)
          .with(TsPatternP.array({ id: TsPatternP.select('ids', TsPatternP.string) }), ({ ids }) => ids.length)
          .otherwise(() => 0)
      }
      return total
    },
  },
  {
    name: 'assertMatching success',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        if (!isNativeConfig(config)) throw new TypeError('invalid config')
        total += 1
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        assertMatching(configPattern, config)
        total += config.retries
      }
      return total
    },
  },
  {
    name: 'assertMatching failure',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        try {
          if (!isNativeConfig(brokenConfig)) throw new TypeError('invalid config')
        } catch (error) {
          if (error instanceof TypeError) total += 1
        }
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        try {
          assertMatching(configPattern, brokenConfig)
        } catch (error) {
          if (error instanceof PatternMismatchError) total += 1
        }
      }
      return total
    },
  },
]
