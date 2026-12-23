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

// returnType must enforce branch returns across cases({...}), cases((group) => ...), tuple cases, and partial
matchBy(action, 'type')
  .returnType<number>()
  .cases({
    add: (value) => value.amount,
    // @ts-expect-error object-map cases enforces returnType instead of falling through to never
    sub: () => 'bad',
    reset: () => 0,
  })

matchBy(action, 'type')
  .returnType<number>()
  .cases((group) => [
    // @ts-expect-error callback group cases enforces returnType
    group('add', 'sub', () => 'bad'),
    group('reset', () => 0),
  ])

const tupleReturnCheck = matchBy(action, 'type').returnType<number>()
// @ts-expect-error tuple cases enforces returnType
tupleReturnCheck.cases([
  ['add', () => 'bad'],
  ['sub', () => 1],
  ['reset', () => 0],
])

matchBy(action, 'type')
  .returnType<number>()
  .partial((group) => [
    // @ts-expect-error callback partial enforces returnType
    group('add', () => 'bad'),
  ])
  .otherwise(() => 0)

const earlyMatchBy = matchBy(action, 'type').with('add', () => 'early-string')
// @ts-expect-error late returnType<number>() incompatible with earlier string output
earlyMatchBy.returnType<number>().otherwise(() => 0)

const _unknownLockedBy = matchBy(action, 'type')
  .returnType<unknown>()
  .with('add', (value) => value.amount)
  .otherwise(() => 0)
type _UnknownLockedBy = Expect<Equal<typeof _unknownLockedBy, unknown>>

// Required-property / union shape checking under .returnType<T>() across matchBy, matchBy.handler, and matchBy.promise
type ActionResult = { readonly kind: 'ok'; readonly delta: number } | { readonly kind: 'noop' }

matchBy(action, 'type')
  .returnType<ActionResult>()
  .cases({
    // @ts-expect-error missing required `delta` (typo `delat`) must be caught in object-map cases
    add: (value) => ({ kind: 'ok', delat: value.amount }),
    sub: (value) => ({ kind: 'ok', delta: -value.amount }),
    reset: () => ({ kind: 'noop' }),
  })

matchBy
  .handler<Action>()('type')
  .returnType<ActionResult>()
  .cases((group) => [
    // @ts-expect-error missing required `delta` (typo `delat`) must be caught in callback group cases
    group('add', (value) => ({ kind: 'ok', delat: value.amount })),
    group('sub', (value) => ({ kind: 'ok', delta: -value.amount })),
    group('reset', () => ({ kind: 'noop' })),
  ])

matchBy
  .promise(Promise.resolve(action), 'type')
  .returnType<number>()
  .cases({
    // @ts-expect-error promise object-map cases reports return mismatch directly on the handler
    add: () => 'BAD',
    sub: (value) => -value.amount,
    reset: () => 0,
  })

// Callback group entry preserves constrained return type instead of defaulting to never
matchBy(action, 'type')
  .returnType<string>()
  .cases((group) => {
    const entry = group('reset', () => 'reset')
    // @ts-expect-error entry.handler returns string, not never or number
    const _wrong: number = entry.handler({ type: 'reset' })
    void _wrong
    return [entry, group('add', 'sub', () => 'delta')]
  })
