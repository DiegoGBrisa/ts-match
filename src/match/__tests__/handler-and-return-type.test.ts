import { describe, expect, it } from 'vitest'
import { isMatching, match, NonExhaustiveMatchError, P } from '../../index.js'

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

  it('does not cache stale validation or captures across mutable child patterns and handles function patterns safely', () => {
    const child: Record<string, unknown> = { id: P.string }
    const arrayPattern = P.array(child)
    const guarded = isMatching(arrayPattern)

    expect(guarded([{ id: 'ok' }])).toBe(true)
    child['id'] = P.select('id', P.string)
    expect(() => guarded([{ id: 'ok' }])).toThrow(TypeError)

    const excludeChild: Record<string, unknown> = { ok: true }
    const excludePattern = P.exclude(excludeChild)
    expect(isMatching(excludePattern, { ok: false })).toBe(true)
    excludeChild['ok'] = P.select()
    expect(() => isMatching(excludePattern, { ok: false })).toThrow(TypeError)

    function sampleFn() {
      return 1
    }
    expect(
      match<unknown>(123)
        .with(sampleFn, () => 'matched-fn')
        .otherwise(() => 'no-match'),
    ).toBe('no-match')
    expect(isMatching(sampleFn, 123)).toBe(false)

    const cyclic: { self?: unknown } = {}
    cyclic.self = cyclic
    const cyclicPattern: unknown = cyclic
    expect(isMatching(cyclicPattern, 123)).toBe(false)

    // Frozen object with dynamic getter must never be cached as deeply immutable
    let returnSelect = false
    const frozenGetterObj: Record<string, unknown> = Object.freeze({
      get x() {
        return returnSelect ? P.select('x') : P.string
      },
    })
    const getterGuard = isMatching(P.array(frozenGetterObj))
    expect(getterGuard([{ x: 'hi' }])).toBe(true)
    returnSelect = true
    expect(() => getterGuard([{ x: 'hi' }])).toThrow(TypeError)

    // Function object with attached capture property works consistently with matchesPattern
    const fnPat = Object.assign(() => undefined, { tag: P.select('tag', P.string) })
    const fnVal = Object.assign(() => undefined, { tag: 'picked' })
    const fnCaptured = match<unknown>(fnVal)
      .with(fnPat, (captured) => captured)
      .otherwise(() => 'miss')
    expect(fnCaptured).toEqual({ tag: 'picked' })

    // Frozen sparse array inheriting a slot from a mutable prototype must not cache as immutable
    const sparseProto: unknown[] = [P.number]
    const sparseTuple: unknown[] = []
    Object.setPrototypeOf(sparseTuple, sparseProto)
    sparseTuple.length = 1
    Object.freeze(sparseTuple)
    const sparseWrapper = P.array(sparseTuple)
    expect(
      match<unknown>([[1]])
        .with(sparseWrapper, (v) => v)
        .otherwise(() => 'miss'),
    ).toEqual([[1]])
    sparseProto[0] = P.collect('xs', P.number)
    expect(
      match<unknown>([[1]])
        .with(sparseWrapper, (v) => v)
        .otherwise(() => 'miss'),
    ).toEqual({ xs: [1] })
  })
})
