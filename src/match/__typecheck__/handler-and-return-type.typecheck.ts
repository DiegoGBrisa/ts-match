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
