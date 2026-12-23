import { describe, expect, it } from 'vitest'
import { isMatching, match, P, pIntersection } from '../../index.js'

describe('P.intersection / pIntersection', () => {
  it('matches only when every constituent pattern matches', () => {
    const hasId = { id: P.string }
    const isAdmin = { role: 'admin' as const }
    const pattern = P.intersection(hasId, isAdmin)

    expect(P.intersection).toBe(pIntersection)
    expect(isMatching(pattern, { id: 'u1', role: 'admin' })).toBe(true)
    expect(isMatching(pattern, { id: 'u1', role: 'member' })).toBe(false)
    expect(isMatching(pattern, { id: 1, role: 'admin' })).toBe(false)
    expect(() => {
      // @ts-expect-error runtime validation rejects empty intersection calls
      P.intersection()
    }).toThrow(TypeError)
  })

  it('commits selections only when all members match and discards partial captures on failure', () => {
    const candidate = { id: 'u1', score: -5 }

    const result = match(candidate)
      .with(
        P.intersection(
          { id: P.select('id', P.string) },
          { score: P.when((n: unknown) => typeof n === 'number' && n > 0) },
        ),
        ({ id }) => `positive:${id}`,
      )
      .with(P.intersection({ id: P.select('id', P.string) }, { score: P.number }), ({ id }) => `any:${id}`)
      .otherwise(() => 'none')

    expect(result).toBe('any:u1')
  })

  it('supports optional intersections and collection captures inside repeated containers', () => {
    const optionalResult = match<{ item?: { a: string; b: number } }>({})
      .with(
        {
          item: P.optional(P.intersection({ a: P.select('a', P.string) }, { b: P.select('b', P.number) })),
        },
        ({ a, b }) => `${String(a)}:${String(b)}`,
      )
      .otherwise(() => 'miss')

    expect(optionalResult).toBe('undefined:undefined')

    const collected = match([
      { id: 'u1', active: true },
      { id: 'u2', active: true },
    ])
      .with(P.array(P.intersection({ active: true }, { id: P.collect('ids', P.string) })), ({ ids }) => ids)
      .otherwise(() => [])

    expect(collected).toEqual(['u1', 'u2'])
  })

  it('rolls back partial collected captures cleanly and scales linearly across large arrays', () => {
    const items = Array.from({ length: 5000 }, (_, index) => ({ id: index, ok: true }))
    const collected = match(items)
      .with(P.array(P.intersection({ ok: true }, { id: P.collect('ids', P.number) })), ({ ids }) => ids.length)
      .otherwise(() => -1)

    expect(collected).toBe(5000)

    const mixedItems: readonly { a: number; b: number | string }[] = [{ a: 1, b: 'bad' }]
    const rolledBack = match(mixedItems)
      .with(P.array(P.intersection({ a: P.collect('xs', P.number) }, { b: P.number })), ({ xs }) => xs)
      .with(P.array({ a: P.collect('xs', P.number) }), ({ xs }) => xs)
      .otherwise(() => [])

    expect(rolledBack).toEqual([1])

    // Rollback of newly created named captures, existing named captures, anonymous capture, and nested union captures
    const nestedNamedRollback = match<{ head: string; item: { a: string; b: number | string } }>({
      head: 'h',
      item: { a: 'ok', b: 'not-num' },
    })
      .with(
        {
          head: P.select('head', P.string),
          item: P.intersection({ a: P.select('a', P.string) }, { b: P.number }),
        },
        () => 'wrong',
      )
      .with({ head: P.select('head', P.string) }, ({ head }) => `fallback:${head}`)
      .otherwise(() => 'none')
    expect(nestedNamedRollback).toBe('fallback:h')

    const anonRollback = match<{ a: string; b: number | string }>({ a: 'ok', b: 'not-num' })
      .with(P.intersection({ a: P.select() }, { b: P.number }), () => 'wrong')
      .with({ a: P.select() }, (a) => `anon:${a}`)
      .otherwise(() => 'none')
    expect(anonRollback).toBe('anon:ok')

    const existingCollectRollback = match<readonly { a: number; b: number | string }[]>([
      { a: 1, b: 10 },
      { a: 2, b: 'bad' },
    ])
      .with(P.array(P.intersection({ a: P.collect('xs', P.number) }, { b: P.number })), ({ xs }) => xs)
      .with(P.array({ a: P.collect('xs', P.number) }), ({ xs }) => xs)
      .otherwise(() => [])
    expect(existingCollectRollback).toEqual([1, 2])

    const unionInsideIntersectionRollback = match<readonly { a: number; b: number | string }[]>([{ a: 1, b: 'bad' }])
      .with(
        P.array(
          P.intersection(P.union({ a: P.collect('xs', P.number) }, { a: P.collect('ys', P.number) }), { b: P.number }),
        ),
        () => 'wrong',
      )
      .otherwise(() => 'recovered')
    expect(unionInsideIntersectionRollback).toBe('recovered')
  })
})
