import { matchBy } from '../../dist/index.js'
import { match as tsPatternMatch } from 'ts-pattern'
import type { RuntimeScenario } from './harness.js'
import { WIDE_TAG_COUNT } from './settings.js'

type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type WideTag = `t${0 | 1 | 2 | 3 | 4 | 5}${Digit}`
type WideEvent = { [K in WideTag]: { readonly type: K; readonly value: number } }[WideTag]

const TAG_WIDTH = 2
const events: readonly WideEvent[] = Array.from({ length: WIDE_TAG_COUNT }, (_, index) => wideEvent(index))

function isWideEvent(event: { readonly type: string; readonly value: number }): event is WideEvent {
  return /^t[0-5]\d$/.test(event.type)
}

function wideEvent(index: number): WideEvent {
  const event = { type: `t${String(index).padStart(TAG_WIDTH, '0')}`, value: index }
  if (!isWideEvent(event)) throw new Error(`not a wide tag: ${event.type}`)
  return event
}

function eventAt(index: number): WideEvent {
  const event = events[index % WIDE_TAG_COUNT]
  if (event === undefined) throw new Error('wide events must not be empty')
  return event
}

const score = (event: WideEvent) => event.value

/** The handwritten baseline: one lookup table keyed by tag. */
const nativeTable = new Map<string, (event: WideEvent) => number>(events.map((event) => [event.type, score]))

const compiledWide = matchBy.handler<WideEvent>()('type').cases({
  t00: score,
  t01: score,
  t02: score,
  t03: score,
  t04: score,
  t05: score,
  t06: score,
  t07: score,
  t08: score,
  t09: score,
  t10: score,
  t11: score,
  t12: score,
  t13: score,
  t14: score,
  t15: score,
  t16: score,
  t17: score,
  t18: score,
  t19: score,
  t20: score,
  t21: score,
  t22: score,
  t23: score,
  t24: score,
  t25: score,
  t26: score,
  t27: score,
  t28: score,
  t29: score,
  t30: score,
  t31: score,
  t32: score,
  t33: score,
  t34: score,
  t35: score,
  t36: score,
  t37: score,
  t38: score,
  t39: score,
  t40: score,
  t41: score,
  t42: score,
  t43: score,
  t44: score,
  t45: score,
  t46: score,
  t47: score,
  t48: score,
  t49: score,
  t50: score,
  t51: score,
  t52: score,
  t53: score,
  t54: score,
  t55: score,
  t56: score,
  t57: score,
  t58: score,
  t59: score,
})

function nativeLookup(iterations: number) {
  let total = 0
  for (let index = 0; index < iterations; index += 1) {
    const event = eventAt(index)
    total += nativeTable.get(event.type)?.(event) ?? 0
  }
  return total
}

function tsMatchFluent(event: WideEvent) {
  return matchBy(event, 'type')
    .with('t00', score)
    .with('t01', score)
    .with('t02', score)
    .with('t03', score)
    .with('t04', score)
    .with('t05', score)
    .with('t06', score)
    .with('t07', score)
    .with('t08', score)
    .with('t09', score)
    .with('t10', score)
    .with('t11', score)
    .with('t12', score)
    .with('t13', score)
    .with('t14', score)
    .with('t15', score)
    .with('t16', score)
    .with('t17', score)
    .with('t18', score)
    .with('t19', score)
    .with('t20', score)
    .with('t21', score)
    .with('t22', score)
    .with('t23', score)
    .with('t24', score)
    .with('t25', score)
    .with('t26', score)
    .with('t27', score)
    .with('t28', score)
    .with('t29', score)
    .with('t30', score)
    .with('t31', score)
    .with('t32', score)
    .with('t33', score)
    .with('t34', score)
    .with('t35', score)
    .with('t36', score)
    .with('t37', score)
    .with('t38', score)
    .with('t39', score)
    .with('t40', score)
    .with('t41', score)
    .with('t42', score)
    .with('t43', score)
    .with('t44', score)
    .with('t45', score)
    .with('t46', score)
    .with('t47', score)
    .with('t48', score)
    .with('t49', score)
    .with('t50', score)
    .with('t51', score)
    .with('t52', score)
    .with('t53', score)
    .with('t54', score)
    .with('t55', score)
    .with('t56', score)
    .with('t57', score)
    .with('t58', score)
    .with('t59', score)
    .exhaustive()
}

function tsPatternFluent(event: WideEvent) {
  return tsPatternMatch(event)
    .with({ type: 't00' }, score)
    .with({ type: 't01' }, score)
    .with({ type: 't02' }, score)
    .with({ type: 't03' }, score)
    .with({ type: 't04' }, score)
    .with({ type: 't05' }, score)
    .with({ type: 't06' }, score)
    .with({ type: 't07' }, score)
    .with({ type: 't08' }, score)
    .with({ type: 't09' }, score)
    .with({ type: 't10' }, score)
    .with({ type: 't11' }, score)
    .with({ type: 't12' }, score)
    .with({ type: 't13' }, score)
    .with({ type: 't14' }, score)
    .with({ type: 't15' }, score)
    .with({ type: 't16' }, score)
    .with({ type: 't17' }, score)
    .with({ type: 't18' }, score)
    .with({ type: 't19' }, score)
    .with({ type: 't20' }, score)
    .with({ type: 't21' }, score)
    .with({ type: 't22' }, score)
    .with({ type: 't23' }, score)
    .with({ type: 't24' }, score)
    .with({ type: 't25' }, score)
    .with({ type: 't26' }, score)
    .with({ type: 't27' }, score)
    .with({ type: 't28' }, score)
    .with({ type: 't29' }, score)
    .with({ type: 't30' }, score)
    .with({ type: 't31' }, score)
    .with({ type: 't32' }, score)
    .with({ type: 't33' }, score)
    .with({ type: 't34' }, score)
    .with({ type: 't35' }, score)
    .with({ type: 't36' }, score)
    .with({ type: 't37' }, score)
    .with({ type: 't38' }, score)
    .with({ type: 't39' }, score)
    .with({ type: 't40' }, score)
    .with({ type: 't41' }, score)
    .with({ type: 't42' }, score)
    .with({ type: 't43' }, score)
    .with({ type: 't44' }, score)
    .with({ type: 't45' }, score)
    .with({ type: 't46' }, score)
    .with({ type: 't47' }, score)
    .with({ type: 't48' }, score)
    .with({ type: 't49' }, score)
    .with({ type: 't50' }, score)
    .with({ type: 't51' }, score)
    .with({ type: 't52' }, score)
    .with({ type: 't53' }, score)
    .with({ type: 't54' }, score)
    .with({ type: 't55' }, score)
    .with({ type: 't56' }, score)
    .with({ type: 't57' }, score)
    .with({ type: 't58' }, score)
    .with({ type: 't59' }, score)
    .exhaustive()
}

function sum(score: (event: WideEvent) => number) {
  return (iterations: number) => {
    let total = 0
    for (let index = 0; index < iterations; index += 1) total += score(eventAt(index))
    return total
  }
}

export const wideUnionScenarios: readonly RuntimeScenario[] = [
  {
    name: 'matchBy fluent, 60 tags',
    native: nativeLookup,
    tsMatch: sum(tsMatchFluent),
    tsPattern: sum(tsPatternFluent),
  },
  {
    name: 'matchBy handler, 60 tags',
    native: nativeLookup,
    tsMatch: sum(compiledWide),
  },
]
