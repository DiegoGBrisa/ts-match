import { describe, expect, it } from 'vitest'
import { matchBy, NonExhaustiveMatchError } from '../../index.js'

describe('matchBy.handler, matchBy.when, and returnType', () => {
  it('compiles reusable direct-key, nested-path, grouped, and object-map handlers', () => {
    type Action = { type: 'add'; amount: number } | { type: 'sub'; amount: number } | { type: 'reset' }

    const fromWith = matchBy
      .handler<Action>()('type')
      .returnType<number>()
      .with('add', (a) => a.amount)
      .with('sub', (a) => -a.amount)
      .with('reset', () => 0)
      .exhaustive()

    const fromCases = matchBy
      .handler<Action>()('type')
      .cases({
        add: (a) => a.amount,
        sub: (a) => -a.amount,
        reset: () => 0,
      })

    const actions: readonly Action[] = [{ type: 'add', amount: 10 }, { type: 'sub', amount: 4 }, { type: 'reset' }]
    expect(actions.map(fromWith)).toEqual([10, -4, 0])
    expect(actions.map(fromCases)).toEqual([10, -4, 0])

    type Nested = { meta: { phase: 'init' } } | { meta: { phase: 'done'; code: number } }
    const fromNested = matchBy
      .handler<Nested>()('meta.phase')
      .with('init', () => 'init')
      .with('done', (n) => `done:${String(n.meta.code)}`)
      .exhaustive()

    expect(fromNested({ meta: { phase: 'done', code: 200 } })).toBe('done:200')

    const withPartial = matchBy
      .handler<Action>()('type')
      .partial({ add: (a) => a.amount })
      .otherwise(() => -1)

    expect(withPartial({ type: 'add', amount: 3 })).toBe(3)
    expect(withPartial({ type: 'reset' })).toBe(-1)

    const incomplete = matchBy
      .handler<Action>()('type')
      .with('add', (a) => a.amount)
    expect(() => {
      // @ts-expect-error runtime non-exhaustive guard for compiled matchBy handler
      const fn = incomplete.exhaustive()
      fn({ type: 'reset' })
    }).toThrow(NonExhaustiveMatchError)
  })

  it('preserves Object.is semantics for -0 vs +0 in matchBy.handler', () => {
    type ZeroTag = { code: number }
    const checkZero = matchBy
      .handler<ZeroTag>()('code')
      .with(0, () => 'pos-zero')
      .otherwise(() => 'other')

    expect(checkZero({ code: 0 })).toBe('pos-zero')
    expect(checkZero({ code: -0 })).toBe('other')
  })

  it('supports .when(...) and .returnType<T>() on sync, promise, and handler matchBy builders', async () => {
    type Event = { type: 'click'; x: number } | { type: 'key'; code: string }

    const describeSync = (event: Event) =>
      matchBy(event, 'type')
        .returnType<string>()
        .when(
          (value) => value.type === 'click' && value.x > 100,
          (value) => `far-click:${String(value.type === 'click' ? value.x : 0)}`,
        )
        .with('click', (value) => `near-click:${String(value.x)}`)
        .with('key', (value) => `key:${value.code}`)
        .exhaustive()

    expect(describeSync({ type: 'click', x: 150 })).toBe('far-click:150')
    expect(describeSync({ type: 'click', x: 10 })).toBe('near-click:10')
    expect(describeSync({ type: 'key', code: 'Enter' })).toBe('key:Enter')

    const compiledWithWhen = matchBy
      .handler<Event>()('type')
      .when(
        (value) => value.type === 'click' && value.x < 0,
        () => 'negative',
      )
      .with('click', () => 'non-negative')
      .with('key', (value) => value.code)
      .exhaustive()

    expect(compiledWithWhen({ type: 'click', x: -5 })).toBe('negative')
    expect(compiledWithWhen({ type: 'click', x: 0 })).toBe('non-negative')

    const asyncResult = await matchBy
      .promise(Promise.resolve<Event>({ type: 'click', x: 200 }), 'type')
      .returnType<string>()
      .when(
        (value) => value.type === 'click' && value.x > 100,
        async (value) => `async-far:${String(value.type)}`,
      )
      .with('click', () => 'near')
      .with('key', (value) => value.code)
      .exhaustive()

    expect(asyncResult).toBe('async-far:click')
  })
})
