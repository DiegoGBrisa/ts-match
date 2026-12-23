import { match, matchBy } from '../../dist/index.js'
import { match as tsPatternMatch } from 'ts-pattern'
import { EVENT_DELTA_MULTIPLIER, EVENT_STOP_MULTIPLIER } from '../benchmark-constants.js'
import {
  benchmarkAsyncEvent as asyncEvent,
  benchmarkAsyncEventCaseMap as asyncEventCaseMap,
} from '../benchmark-event-fixtures.js'
import type { RuntimeScenario } from './harness.js'

export const asyncScenarios: readonly RuntimeScenario[] = [
  {
    name: 'promise object pattern',
    native: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = await asyncEvent()
        total += event.type === 'delta' ? await Promise.resolve(event.value) : 0
      }
      return total
    },
    tsMatch: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += await match
          .promise(asyncEvent())
          .with({ type: 'delta' }, async (value) => value.value)
          .otherwise(async () => 0)
      }
      return total
    },
    tsPattern: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = await asyncEvent()
        total += await tsPatternMatch(event)
          .with({ type: 'delta' }, async (value) => value.value)
          .otherwise(async () => 0)
      }
      return total
    },
  },
  {
    name: 'promise discriminant dispatch',
    native: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = await asyncEvent()
        switch (event.type) {
          case 'start':
            total += await asyncEventCaseMap.start(event)
            break
          case 'delta':
            total += await asyncEventCaseMap.delta(event)
            break
          case 'stop':
            total += await asyncEventCaseMap.stop(event)
            break
        }
      }
      return total
    },
    tsMatch: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += await matchBy.promise(asyncEvent(), 'type').cases(asyncEventCaseMap)
      }
      return total
    },
    tsPattern: async (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = await asyncEvent()
        total += await tsPatternMatch(event)
          .with({ type: 'start' }, async (value) => value.value)
          .with({ type: 'delta' }, async (value) => value.value * EVENT_DELTA_MULTIPLIER)
          .with({ type: 'stop' }, async (value) => value.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
  },
]
