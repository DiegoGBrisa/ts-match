import { isMatching, matchBy, P } from '@diegogbrisa/ts-match'

type CounterAction =
  | { readonly type: 'increment'; readonly amount: number }
  | { readonly type: 'decrement'; readonly amount: number }
  | { readonly type: 'reset' }

const telemetryPattern = P.exact({ event: P.string, count: P.number })
export const isTelemetry = isMatching(telemetryPattern)

export const counterDelta = matchBy
  .handler<CounterAction>()('type')
  .cases({
    increment: (value) => value.amount,
    decrement: (value) => -value.amount,
    reset: () => 0,
  })

export function applyCounter(count: number, action: CounterAction) {
  return matchBy(action, 'type')
    .returnType<number>()
    .with('increment', (value) => count + value.amount)
    .with('decrement', (value) => count - value.amount)
    .with('reset', () => 0)
    .exhaustive()
}
