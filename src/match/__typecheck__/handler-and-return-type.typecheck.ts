import { match, P } from '../../index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

type State = { status: 'idle' } | { status: 'ready'; label: string }
declare const state: State

const _label = match(state)
  .returnType<string>()
  .with({ status: 'idle' }, () => 'idle')
  .with({ status: 'ready' }, ({ label }) => label)
  .exhaustive()

type _LabelIsString = Expect<Equal<typeof _label, string>>

match(state)
  .returnType<string>()
  .with({ status: 'idle' }, () => 'ok')
  // @ts-expect-error returnType rejects mistyped branch return directly at the branch
  .with({ status: 'ready' }, () => 123)
  .exhaustive()

export const handleState = match
  .handler<State>()
  .returnType<string>()
  .with({ status: 'idle' }, () => 'idle')
  .with({ status: 'ready', label: P.select() }, (text) => text)
  .exhaustive()

type _HandlerSignature = Expect<Equal<typeof handleState, (value: State) => string>>

const _asyncLabel = match
  .promise(Promise.resolve(state))
  .returnType<string>()
  .with({ status: 'idle' }, () => 'idle')
  .with({ status: 'ready' }, async ({ label }) => label)
  .exhaustive()

type _AsyncLabel = Expect<Equal<typeof _asyncLabel, Promise<string>>>

match
  .promise(Promise.resolve(state))
  .returnType<string>()
  .with({ status: 'idle' }, () => 'idle')
  // @ts-expect-error promise returnType rejects mismatched branch return
  .with({ status: 'ready' }, async () => 42)
  .exhaustive()

// returnType<unknown>() preserves unknown instead of falling back to branch union
const _unknownLocked = match(state)
  .returnType<unknown>()
  .with({ status: 'idle' }, () => 'idle')
  .with({ status: 'ready' }, ({ label }) => label)
  .exhaustive()
type _UnknownLocked = Expect<Equal<typeof _unknownLocked, unknown>>

// returnType<never>() rejects non-never branch returns
match(state)
  .returnType<never>()
  // @ts-expect-error returnType<never>() must not be treated as unconstrained
  .with({ status: 'idle' }, () => 'oops')
  .otherwise(() => {
    throw new Error('fail')
  })

// returnType<T>() called after incompatible prior branches is rejected
const earlyOutput = match(state).with({ status: 'idle' }, () => 123)
// @ts-expect-error earlier output 123 is not assignable to string
earlyOutput
  .returnType<string>()
  .with({ status: 'ready' }, ({ label }) => label)
  .exhaustive()

// returnType<T>() enforces union/required-property shapes directly at the offending branch
type AppView = { readonly status: 'idle' } | { readonly status: 'ready'; readonly label: string }

match(state)
  .returnType<AppView>()
  .with({ status: 'idle' }, () => ({ status: 'idle' }))
  // @ts-expect-error missing required `label` (typo `labl`) must be caught directly at the branch
  .with({ status: 'ready' }, ({ label }) => ({ status: 'ready', labl: label }))
  .exhaustive()

match
  .handler<State>()
  .returnType<AppView>()
  .with({ status: 'idle' }, () => ({ status: 'idle' }))
  // @ts-expect-error missing required `label` (typo `labl`) must be caught on match.handler
  .with({ status: 'ready' }, ({ label }) => ({ status: 'ready', labl: label }))
  .exhaustive()

match
  .promise(Promise.resolve(state))
  .returnType<AppView>()
  .with({ status: 'idle' }, () => ({ status: 'idle' }))
  // @ts-expect-error missing required `label` (typo `labl`) must be caught on match.promise
  .with({ status: 'ready' }, async ({ label }) => ({ status: 'ready', labl: label }))
  .exhaustive()
