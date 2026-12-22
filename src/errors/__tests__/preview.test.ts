import { describe, expect, it } from 'vitest'
import { assertMatching, P, PatternMismatchError } from '../../index.js'
import { preview } from '../index.js'

describe('preview and mismatch diagnostics', () => {
  it('formats built-in P.* helpers cleanly instead of empty objects', () => {
    expect(preview(P.date)).toBe('P.date')
    expect(preview(P.string)).toBe('P.string')
    expect(preview(P.nan)).toBe('P.nan')
    expect(preview(P.nullish)).toBe('P.nullish')
    expect(preview(P.error)).toBe('P.error')
    expect(preview(P.regexp)).toBe('P.regexp')
    expect(preview(P.regex(/^ok/i))).toBe('P.regex(/^ok/i)')
    expect(preview(P.temporal)).toBe('P.temporal')
    expect(preview(P.temporalInstant)).toBe('P.temporalInstant')
    expect(preview(P.union('a', 'b'))).toBe('P.union("a", "b")')
    expect(preview(P.intersection({ a: P.string }, { b: P.number }))).toBe(
      'P.intersection({ "a": P.string }, { "b": P.number })',
    )
    expect(preview(P.map(P.string, P.number))).toBe('P.map(P.string, P.number)')
    expect(preview(P.map(['id', P.string]))).toBe('P.map(["id", P.string])')
    expect(preview(P.set(P.string, P.number))).toBe('P.set(P.string, P.number)')
    expect(preview(P.exact({ id: P.string }))).toBe('P.exact({ "id": P.string })')
    expect(preview(P.array(P.collect('ids', P.string)))).toBe('P.array(P.collect("ids", P.string))')
    expect(preview(P.select())).toBe('P.select()')
    expect(preview(P.select('name', P.string))).toBe('P.select("name", P.string)')
  })

  it('formats Map, Set, Date, RegExp, Error, special numbers, undefined, and shared vs circular references', () => {
    expect(preview(new Map([['a', 1]]))).toBe('Map(1) { "a" => 1 }')
    expect(preview(new Set(['x', 'y']))).toBe('Set(2) { "x", "y" }')
    expect(preview(new Date('2026-01-01T00:00:00.000Z'))).toBe('Date(2026-01-01T00:00:00.000Z)')
    expect(preview(new Date('bad'))).toBe('Date(Invalid Date)')
    expect(preview(/abc/gi)).toBe('/abc/gi')
    expect(preview(new TypeError('bad input'))).toBe('TypeError("bad input")')
    expect(preview(Number.NaN)).toBe('NaN')
    expect(preview(Number.POSITIVE_INFINITY)).toBe('Infinity')
    expect(preview(-0)).toBe('-0')
    expect(preview({ a: undefined })).toBe('{ "a": undefined }')

    const shared = { id: 1 }
    expect(preview({ left: shared, right: shared })).toBe('{ "left": { "id": 1 }, "right": { "id": 1 } }')

    const cyclic: { self?: unknown } = {}
    cyclic.self = cyclic
    expect(preview(cyclic)).toBe('{ "self": [Circular] }')
  })

  it('reports mismatchPath and reason on PatternMismatchError for objects and exact patterns', () => {
    const captureMismatch = (pattern: unknown, value: unknown) => {
      try {
        assertMatching(pattern, value)
        throw new Error('expected assertMatching to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(PatternMismatchError)
        return error instanceof PatternMismatchError ? error : undefined
      }
    }

    const nested = captureMismatch({ user: { age: P.number } }, { user: { age: '42' } })
    expect(nested?.mismatchPath).toBe('$.user.age')
    expect(nested?.reason).toBe('expected P.number, received "42"')
    expect(nested?.message).toContain('at $.user.age: expected P.number, received "42"')

    const missing = captureMismatch({ user: { id: P.string } }, { user: {} })
    expect(missing?.mismatchPath).toBe('$.user.id')
    expect(missing?.reason).toContain('missing required property')

    const exactExtra = captureMismatch(P.exact({ id: P.string }), { id: 'u1', extra: true })
    expect(exactExtra?.mismatchPath).toBe('$.extra')
    expect(exactExtra?.reason).toContain('unexpected extra property')
  })

  it('reports mismatchPath and reason on PatternMismatchError for collections and intersections', () => {
    const captureMismatch = (pattern: unknown, value: unknown) => {
      try {
        assertMatching(pattern, value)
        throw new Error('expected assertMatching to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(PatternMismatchError)
        return error instanceof PatternMismatchError ? error : undefined
      }
    }

    const arrayItem = captureMismatch({ items: P.array(P.number) }, { items: [1, 'bad'] })
    expect(arrayItem?.mismatchPath).toBe('$.items[1]')
    expect(arrayItem?.reason).toBe('expected P.number, received "bad"')

    const emptyArray = captureMismatch(P.nonEmptyArray(P.string), [])
    expect(emptyArray?.mismatchPath).toBe('$')
    expect(emptyArray?.reason).toContain('expected non-empty array')

    const tupleMissing = captureMismatch([P.string, P.number], ['only-one'])
    expect(tupleMissing?.mismatchPath).toBe('$[1]')
    expect(tupleMissing?.reason).toContain('missing tuple element')

    const recordValue = captureMismatch(P.record(P.string, P.number), { ok: 1, bad: 'nope' })
    expect(recordValue?.mismatchPath).toBe('$.bad')
    expect(recordValue?.reason).toBe('expected P.number, received "nope"')

    const intersectionFail = captureMismatch(P.intersection({ a: P.string }, { b: P.number }), { a: 'ok', b: 'no' })
    expect(intersectionFail?.mismatchPath).toBe('$.b')
    expect(intersectionFail?.reason).toBe('expected P.number, received "no"')
  })
})
