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
})
