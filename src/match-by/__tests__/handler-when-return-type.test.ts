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

  it('keeps matchBy case maps safe under mutation, non-enumerable keys, and compiled handler snapshots', () => {
    type Tag = { type: 'a' } | { type: 'b' }
    const mutableCases = {
      a: () => 'a',
      b: () => 'b',
    }

    const compiled = matchBy.handler<Tag>()('type').cases(mutableCases)
    expect(compiled({ type: 'a' })).toBe('a')

    // Mutating caller's case map after compilation must not affect compiled handler
    mutableCases.a = () => 'mutated'
    expect(compiled({ type: 'a' })).toBe('a')

    const tagA = ((): Tag => ({ type: 'a' }))()
    const tagB = ((): Tag => ({ type: 'b' }))()

    // Mutating a non-frozen case map to an invalid handler must still throw on direct matchBy(...).cases(...)
    Object.defineProperty(mutableCases, 'b', { value: 'not-a-function', enumerable: true, configurable: true })
    expect(() => matchBy(tagA, 'type').cases(mutableCases)).toThrow(TypeError)

    // Non-enumerable own properties must not be matched even on frozen case maps
    const frozenMap = { a: () => 'a', b: () => 'hidden' }
    Object.defineProperty(frozenMap, 'b', { value: () => 'hidden', enumerable: false })
    Object.freeze(frozenMap)
    expect(matchBy(tagA, 'type').cases(frozenMap)).toBe('a')
    expect(() => matchBy(tagB, 'type').cases(frozenMap)).toThrow(NonExhaustiveMatchError)

    // matchBy.handler error messages identify matchBy.handler
    const invalidHandlerBuilder = matchBy.handler<Tag>()('type')
    expect(() => {
      // @ts-expect-error runtime validation for invalid predicate
      invalidHandlerBuilder.when('not-a-fn', () => 1)
    }).toThrow('matchBy.handler(...).when(...) predicate must be a function.')
  })

  it('covers symbol keys, nested maps, grouped handlers, fallbacks, and matched-builder short-circuits', () => {
    const symA = Symbol('a')
    const symB = Symbol('b')
    type SymEvent = { kind: typeof symA; v: number } | { kind: typeof symB; v: string }

    const symMap = {
      [symA]: (e: Extract<SymEvent, { kind: typeof symA }>) => e.v,
      [symB]: (e: Extract<SymEvent, { kind: typeof symB }>) => e.v.length,
    }
    const compiledSym = matchBy.handler<SymEvent>()('kind').cases(symMap)
    expect(compiledSym({ kind: symA, v: 7 })).toBe(7)
    expect(compiledSym({ kind: symB, v: 'abc' })).toBe(3)
    expect(() => {
      // @ts-expect-error runtime non-exhaustive check with unknown symbol tag
      compiledSym({ kind: Symbol('other'), v: 0 })
    }).toThrow(NonExhaustiveMatchError)

    type BoolTag = { meta: { ok: true; n: number } } | { meta: { ok: false; msg: string } }
    const nestedCases = matchBy
      .handler<BoolTag>()('meta.ok')
      .cases({
        true: (x) => x.meta.n,
        false: (x) => x.meta.msg.length,
      })
    expect(nestedCases({ meta: { ok: true, n: 5 } })).toBe(5)
    expect(nestedCases({ meta: { ok: false, msg: 'no' } })).toBe(2)

    const nestedOtherwise = matchBy
      .handler<BoolTag>()(['meta', 'ok'])
      .with(true, (x) => x.meta.n)
      .otherwise(() => -1)
    expect(nestedOtherwise({ meta: { ok: true, n: 9 } })).toBe(9)
    expect(nestedOtherwise({ meta: { ok: false, msg: 'x' } })).toBe(-1)

    const groupedCompiled = matchBy
      .handler<{ type: 'a' | 'b' | 'c' }>()('type')
      .cases((group) => [group('a', 'b', () => 'ab'), group('c', () => 'c')])
    expect(groupedCompiled({ type: 'b' })).toBe('ab')
    expect(groupedCompiled({ type: 'c' })).toBe('c')

    const partialMap = { a: () => 'from-a' }
    const compiledPartial = matchBy
      .handler<{ type: 'a' | 'b' }>()('type')
      .partial(partialMap)
      .otherwise(() => 'fallback')
    partialMap.a = () => 'mutated'
    expect(compiledPartial({ type: 'a' })).toBe('from-a')
    expect(compiledPartial({ type: 'b' })).toBe('fallback')

    // Direct-key fallback & non-exhaustive on compiled when-chain
    const directOtherwise = matchBy
      .handler<{ type: 'a' | 'b' }>()('type')
      .with('a', () => 1)
      .otherwise(() => 2)
    expect(directOtherwise({ type: 'b' })).toBe(2)

    // Matched sync matchBy short-circuit branches (.when, .returnType, .partial, .cases, .otherwise)
    type Two = { type: 'a'; n: number } | { type: 'b'; s: string }
    const valA = ((): Two => ({ type: 'a', n: 10 }))()
    const shortCircuit1 = matchBy(valA, 'type')
      .with('a', (v) => v.n)
      .returnType<number>()
      .when(
        () => true,
        () => 999,
      )
      .partial({ b: () => 888 })
      .otherwise(() => 777)
    expect(shortCircuit1).toBe(10)

    const shortCircuit2 = matchBy(valA, 'type')
      .with('a', (v) => v.n)
      .cases({ b: () => 888 })
    expect(shortCircuit2).toBe(10)

    // Mutating caller's tuple path or grouped tag array must not mutate compiled matchBy.handler
    const mutablePath: ['meta', 'type'] = ['meta', 'type']
    type PathSnapshotInput =
      | { meta: { type: 'a' }; other: { type: 'a' | 'b' } }
      | { meta: { type: 'b' }; other: { type: 'a' | 'b' } }
    const pathSnapshotHandler = matchBy
      .handler<PathSnapshotInput>()(mutablePath)
      .with('a', () => 'got-a')
      .with('b', () => 'got-b')
      .exhaustive()
    Object.assign(mutablePath, ['other', 'type'])
    expect(pathSnapshotHandler({ meta: { type: 'a' }, other: { type: 'b' } })).toBe('got-a')

    const mutableTags: ('a' | 'b')[] = ['a']
    const tagSnapshotHandler = matchBy
      .handler<{ type: 'a' | 'b' }>()('type')
      .when(
        () => false,
        () => 'never',
      )
      .partial((group) => [group(mutableTags, () => 'from-group')])
      .otherwise(() => 'fallback')
    mutableTags[0] = 'b'
    expect(tagSnapshotHandler({ type: 'a' })).toBe('from-group')
    expect(tagSnapshotHandler({ type: 'b' })).toBe('fallback')
  })
})
