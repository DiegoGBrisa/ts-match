import { describe, expect, it } from 'vitest'
import { matchBy } from '../../index.js'

describe('matchBy lazy paths and single-pass case-map validation', () => {
  it('evaluates paths lazily before matching .when(...) across sync, handler, and promise builders', async () => {
    type LazyEvent = { type: 'a' } | { type: 'b' }
    let reads = 0
    const tracked = ((): LazyEvent => ({
      get type() {
        reads += 1
        return 'a' as const
      },
    }))()

    expect(
      matchBy(tracked, 'type')
        .when(
          () => true,
          () => 'hit',
        )
        .with('a', () => 'a')
        .with('b', () => 'b')
        .exhaustive(),
    ).toBe('hit')
    expect(reads).toBe(0)

    const compiledLazy = matchBy
      .handler<LazyEvent>()('type')
      .when(
        () => true,
        () => 'hit',
      )
      .with('a', () => 'a')
      .with('b', () => 'b')
      .exhaustive()
    expect(compiledLazy(tracked)).toBe('hit')
    expect(reads).toBe(0)

    const promiseLazy = await matchBy
      .promise(Promise.resolve(tracked), 'type')
      .when(
        () => true,
        () => 'hit',
      )
      .with('a', () => 'a')
      .with('b', () => 'b')
      .exhaustive()
    expect(promiseLazy).toBe('hit')
    expect(reads).toBe(0)
  })

  it('validates and snapshots object case maps in one pass and does not cache frozen getter maps', () => {
    type LazyEvent = { type: 'a' } | { type: 'b' }

    let caseReads = 0
    const singleReadCases = {
      get a() {
        caseReads += 1
        return () => 'ok-a'
      },
      b: () => 'ok-b',
    }
    const singleReadCompiled = matchBy.handler<LazyEvent>()('type').cases(singleReadCases)
    expect(caseReads).toBe(1)
    expect(singleReadCompiled({ type: 'a' })).toBe('ok-a')

    let returnValid = true
    const frozenGetterCases = { a: () => 'ok', b: () => 'b' }
    Object.defineProperty(frozenGetterCases, 'a', {
      enumerable: true,
      configurable: false,
      get() {
        return returnValid ? () => 'ok' : 'not-a-function'
      },
    })
    Object.freeze(frozenGetterCases)

    const tagA = ((): LazyEvent => ({ type: 'a' }))()
    expect(matchBy(tagA, 'type').cases(frozenGetterCases)).toBe('ok')
    returnValid = false
    expect(() => matchBy(tagA, 'type').cases(frozenGetterCases)).toThrow(TypeError)
  })
})
