import { matchBy } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type Action = { type: 'add'; amount: number } | { type: 'sub'; amount: number } | { type: 'reset' }

declare const action: Action

export const compiledFromWith = matchBy
  .handler<Action>()('type')
  .returnType<number>()
  .with('add', (value) => value.amount)
  .with('sub', (value) => -value.amount)
  .with('reset', () => 0)
  .exhaustive()

type _CompiledWithType = Expect<Equal<typeof compiledFromWith, (value: Action) => number>>

export const compiledFromCases = matchBy
  .handler<Action>()('type')
  .cases({
    add: (value) => value.amount,
    sub: (value) => -value.amount,
    reset: () => 0,
  })

type _CompiledCasesType = Expect<Equal<typeof compiledFromCases, (value: Action) => number>>

matchBy(action, 'type')
  .returnType<number>()
  .with('add', (value) => value.amount)
  // @ts-expect-error returnType rejects mistyped matchBy branch return
  .with('sub', () => 'not-a-number')
  .with('reset', () => 0)
  .exhaustive()

export const guarded = matchBy(action, 'type')
  .when(
    (value): value is Extract<Action, { type: 'reset' }> => value.type === 'reset',
    () => 0,
  )
  .with('add', (value) => value.amount)
  .with('sub', (value) => -value.amount)
  .exhaustive()

type _GuardedType = Expect<Equal<typeof guarded, number>>
