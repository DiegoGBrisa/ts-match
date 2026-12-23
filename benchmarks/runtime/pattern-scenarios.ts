import { isMatching, match, P } from '../../dist/index.js'
import { isMatching as tsPatternIsMatching, match as tsPatternMatch, P as TsPatternP } from 'ts-pattern'
import {
  ARRAY_VALUE_FIVE,
  ARRAY_VALUE_FOUR,
  EVENT_DELTA_VALUE,
  EVENT_START_VALUE,
  EVENT_STOP_VALUE,
} from '../benchmark-constants.js'
import { benchmarkEventAt as eventAt, type BenchmarkEvent } from '../benchmark-event-fixtures.js'
import type { RuntimeScenario, RuntimeTask } from './harness.js'

const TUPLE_LENGTH = 3
const tupleValue: unknown = ['ok', EVENT_START_VALUE, true]
const arrayValue: unknown = [EVENT_START_VALUE, EVENT_DELTA_VALUE, EVENT_STOP_VALUE, ARRAY_VALUE_FOUR, ARRAY_VALUE_FIVE]
const recordValue: unknown = { one: '1', two: '2', three: '3' }

const tuplePattern = [P.string, P.number, P.boolean] as const
const tsPatternTuplePattern = [TsPatternP.string, TsPatternP.number, TsPatternP.boolean] as const
const arrayPattern = P.array(P.number)
const tsPatternArrayPattern = TsPatternP.array(TsPatternP.number)
const recordPattern = P.record(P.string, P.string)
const tsPatternRecordPattern = TsPatternP.record(TsPatternP.string, TsPatternP.string)

/** Counts the events a classifier accepts. */
function countEvents(classify: (event: BenchmarkEvent) => boolean): RuntimeTask {
  return (iterations) => {
    let total = 0
    for (let index = 0; index < iterations; index += 1) if (classify(eventAt(index))) total += 1
    return total
  }
}

/** Counts how often a classifier accepts one fixed value. */
function countValue(value: unknown, classify: (value: unknown) => boolean): RuntimeTask {
  return (iterations) => {
    let total = 0
    for (let index = 0; index < iterations; index += 1) if (classify(value)) total += 1
    return total
  }
}

function isNativeRecordOfStrings(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  for (const key in value) if (typeof Reflect.get(value, key) !== 'string') return false
  return true
}

export const patternScenarios: readonly RuntimeScenario[] = [
  {
    name: 'object pattern',
    native: countEvents((event) => event.type === 'delta' && typeof event.value === 'number'),
    tsMatch: countEvents((event) =>
      match(event)
        .with({ type: 'delta', value: P.number }, () => true)
        .otherwise(() => false),
    ),
    tsPattern: countEvents((event) =>
      tsPatternMatch(event)
        .with({ type: 'delta', value: TsPatternP.number }, () => true)
        .otherwise(() => false),
    ),
  },
  {
    name: 'nested object pattern',
    native: countEvents((event) => event.meta.phase === 'active' && typeof event.value === 'number'),
    tsMatch: countEvents((event) =>
      match(event)
        .with({ meta: { phase: 'active' }, value: P.number }, () => true)
        .otherwise(() => false),
    ),
    tsPattern: countEvents((event) =>
      tsPatternMatch(event)
        .with({ meta: { phase: 'active' }, value: TsPatternP.number }, () => true)
        .otherwise(() => false),
    ),
  },
  {
    name: 'tuple pattern',
    native: countValue(tupleValue, (value) => {
      if (!Array.isArray(value) || value.length !== TUPLE_LENGTH) return false
      const items: readonly unknown[] = value
      const [first, second, third] = items
      return typeof first === 'string' && typeof second === 'number' && typeof third === 'boolean'
    }),
    tsMatch: countValue(tupleValue, (value) =>
      match(value)
        .with(tuplePattern, () => true)
        .otherwise(() => false),
    ),
    tsPattern: countValue(tupleValue, (value) =>
      tsPatternMatch(value)
        .with(tsPatternTuplePattern, () => true)
        .otherwise(() => false),
    ),
  },
  {
    name: 'array pattern',
    native: countValue(arrayValue, (value) => Array.isArray(value) && value.every((item) => typeof item === 'number')),
    tsMatch: countValue(arrayValue, (value) =>
      match(value)
        .with(arrayPattern, () => true)
        .otherwise(() => false),
    ),
    tsPattern: countValue(arrayValue, (value) =>
      tsPatternMatch(value)
        .with(tsPatternArrayPattern, () => true)
        .otherwise(() => false),
    ),
  },
  {
    name: 'predicate classifier',
    native: countEvents((event) => event.type === 'delta'),
    tsMatch: countEvents((event) =>
      match(event)
        .with({ type: 'delta' }, () => true)
        .otherwise(() => false),
    ),
    tsPattern: countEvents((event) =>
      tsPatternMatch(event)
        .with({ type: 'delta' }, () => true)
        .otherwise(() => false),
    ),
  },
  {
    name: 'isMatching primitive',
    native: countValue('value', (value) => typeof value === 'string'),
    tsMatch: countValue('value', (value) => isMatching(P.string, value)),
    tsPattern: countValue('value', (value) => tsPatternIsMatching(TsPatternP.string, value)),
  },
  {
    name: 'isMatching record',
    native: countValue(recordValue, isNativeRecordOfStrings),
    tsMatch: countValue(recordValue, (value) => isMatching(recordPattern, value)),
    tsPattern: countValue(recordValue, (value) => tsPatternIsMatching(tsPatternRecordPattern, value)),
  },
]
