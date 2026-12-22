import { describe, expect, it } from 'vitest'
import { match, NonExhaustiveMatchError, P } from '../../index.js'

describe('match.handler and returnType', () => {
  it('compiles reusable exhaustive and fallback handlers with match.handler<T>()', () => {
    type Item = { type: 'text'; body: string } | { type: 'count'; value: number }

    const render = match
      .handler<Item>()
      .returnType<string>()
      .with({ type: 'text', body: P.select() }, (body) => body.toUpperCase())
      .with({ type: 'count' }, ({ value }) => `#${String(value)}`)
      .exhaustive()

    const items: readonly Item[] = [
      { type: 'text', body: 'hello' },
      { type: 'count', value: 7 },
    ]
    expect(items.map(render)).toEqual(['HELLO', '#7'])

    const classify = match
      .handler<number>()
      .when(
        (n) => n > 0,
        () => 'positive',
      )
      .with(0, () => 'zero')
      .otherwise(() => 'negative')

    expect([-2, 0, 5].map(classify)).toEqual(['negative', 'zero', 'positive'])

    const incomplete = match.handler<'a' | 'b'>().with('a', () => 1)
    expect(() => {
      // @ts-expect-error runtime non-exhaustive guard for compiled handler
      const fn = incomplete.exhaustive()
      fn('b')
    }).toThrow(NonExhaustiveMatchError)
  })

  it('preserves runtime behavior with returnType on sync and promise matchers', async () => {
    type State = { status: 'idle' } | { status: 'ready'; label: string }
    const state = ((): State => ({ status: 'ready', label: 'ok' }))()

    const syncResult = match(state)
      .returnType<string>()
      .with({ status: 'idle' }, () => 'waiting')
      .with({ status: 'ready' }, ({ label }) => label)
      .exhaustive()

    expect(syncResult).toBe('ok')

    const asyncResult = await match
      .promise(Promise.resolve(state))
      .returnType<string>()
      .with({ status: 'idle' }, () => 'waiting')
      .with({ status: 'ready' }, async ({ label }) => label)
      .exhaustive()

    expect(asyncResult).toBe('ok')
  })
})
