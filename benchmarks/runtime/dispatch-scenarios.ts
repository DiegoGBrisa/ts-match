import { match, matchBy } from '../../dist/index.js'
import { match as tsPatternMatch, P as TsPatternP } from 'ts-pattern'
import { EVENT_DELTA_MULTIPLIER, EVENT_STOP_MULTIPLIER } from '../benchmark-constants.js'
import {
  benchmarkEventAt as eventAt,
  benchmarkEventCaseMap as eventCaseMap,
  type BenchmarkEvent,
} from '../benchmark-event-fixtures.js'
import type { RuntimeScenario } from './harness.js'

function nativeScore(event: BenchmarkEvent) {
  switch (event.type) {
    case 'start':
      return event.value
    case 'delta':
      return event.value * EVENT_DELTA_MULTIPLIER
    case 'stop':
      return event.value * EVENT_STOP_MULTIPLIER
  }
}

function nativePhaseScore(event: BenchmarkEvent) {
  switch (event.meta.phase) {
    case 'open':
      return event.value
    case 'active':
      return event.value * EVENT_DELTA_MULTIPLIER
    case 'closed':
      return event.value * EVENT_STOP_MULTIPLIER
  }
}

function nativeSwitch(iterations: number) {
  let total = 0
  for (let index = 0; index < iterations; index += 1) total += nativeScore(eventAt(index))
  return total
}

const compiledDispatch = matchBy
  .handler<BenchmarkEvent>()('type')
  .cases({
    start: (event) => event.value,
    delta: (event) => event.value * EVENT_DELTA_MULTIPLIER,
    stop: (event) => event.value * EVENT_STOP_MULTIPLIER,
  })

const compiledStructural = match
  .handler<BenchmarkEvent>()
  .with({ type: 'delta', meta: { phase: 'active' } }, (event) => event.value * EVENT_DELTA_MULTIPLIER)
  .with({ type: 'stop' }, (event) => event.value * EVENT_STOP_MULTIPLIER)
  .otherwise((event) => event.value)

export const dispatchScenarios: readonly RuntimeScenario[] = [
  {
    name: 'discriminant dispatch',
    native: nativeSwitch,
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += matchBy(eventAt(index), 'type')
          .with('start', (event) => event.value)
          .with('delta', (event) => event.value * EVENT_DELTA_MULTIPLIER)
          .with('stop', (event) => event.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(eventAt(index))
          .with({ type: 'start' }, (event) => event.value)
          .with({ type: 'delta' }, (event) => event.value * EVENT_DELTA_MULTIPLIER)
          .with({ type: 'stop' }, (event) => event.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
  },
  {
    name: 'discriminant cases hoisted',
    native: nativeSwitch,
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) total += matchBy(eventAt(index), 'type').cases(eventCaseMap)
      return total
    },
  },
  {
    name: 'compiled matchBy handler',
    native: nativeSwitch,
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) total += compiledDispatch(eventAt(index))
      return total
    },
  },
  {
    name: 'compiled match handler',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = eventAt(index)
        if (event.type === 'delta' && event.meta.phase === 'active') total += event.value * EVENT_DELTA_MULTIPLIER
        else if (event.type === 'stop') total += event.value * EVENT_STOP_MULTIPLIER
        else total += event.value
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) total += compiledStructural(eventAt(index))
      return total
    },
  },
  {
    name: 'nested path dispatch',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) total += nativePhaseScore(eventAt(index))
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += matchBy(eventAt(index), 'meta.phase')
          .with('open', (event) => event.value)
          .with('active', (event) => event.value * EVENT_DELTA_MULTIPLIER)
          .with('closed', (event) => event.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(eventAt(index))
          .with({ meta: { phase: 'open' } }, (event) => event.value)
          .with({ meta: { phase: 'active' } }, (event) => event.value * EVENT_DELTA_MULTIPLIER)
          .with({ meta: { phase: 'closed' } }, (event) => event.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
  },
  {
    name: 'grouped cases',
    native: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        const event = eventAt(index)
        total += event.type === 'stop' ? event.value * EVENT_STOP_MULTIPLIER : event.value
      }
      return total
    },
    tsMatch: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += matchBy(eventAt(index), 'type').cases((group) => [
          group(['start', 'delta'], (event) => event.value),
          group('stop', (event) => event.value * EVENT_STOP_MULTIPLIER),
        ])
      }
      return total
    },
    tsPattern: (iterations) => {
      let total = 0
      for (let index = 0; index < iterations; index += 1) {
        total += tsPatternMatch(eventAt(index))
          .with({ type: TsPatternP.union('start', 'delta') }, (event) => event.value)
          .with({ type: 'stop' }, (event) => event.value * EVENT_STOP_MULTIPLIER)
          .exhaustive()
      }
      return total
    },
  },
]
