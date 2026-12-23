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

  it('handles P.collect in arrays/records, numeric record keys, throwing getters, and compact shared DAGs safely', () => {
    const captureMismatch = (pattern: unknown, value: unknown) => {
      try {
        assertMatching(pattern, value)
        throw new Error('expected assertMatching to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(PatternMismatchError)
        return error instanceof PatternMismatchError ? error : undefined
      }
    }

    const arrayCollect = captureMismatch(P.array(P.collect('ids', P.number)), [1, 'bad'])
    expect(arrayCollect?.mismatchPath).toBe('$[1]')
    expect(arrayCollect?.reason).toBe('expected P.number, received "bad"')

    const recordCollect = captureMismatch(P.record(P.string, P.collect('vals', P.number)), { ok: 1, bad: 'x' })
    expect(recordCollect?.mismatchPath).toBe('$.bad')
    expect(recordCollect?.reason).toBe('expected P.number, received "x"')

    const numericRecordKey = captureMismatch(P.record(P.number, P.string), { 1: 42 })
    expect(numericRecordKey?.mismatchPath).toBe('$["1"]')
    expect(numericRecordKey?.reason).toBe('expected P.string, received 42')

    let getterCalls = 0
    const throwingAfterFirst = {
      get a() {
        getterCalls += 1
        if (getterCalls === 1) return 'bad'
        throw new Error('getter exploded on diagnostic pass')
      },
    }
    const safeError = captureMismatch({ a: P.number }, throwingAfterFirst)
    expect(safeError).toBeInstanceOf(PatternMismatchError)

    const partialThrowingObj = {
      ok: 1,
      get boom() {
        throw new Error('field boom')
      },
      after: 2,
    }
    expect(preview(partialThrowingObj)).toBe('{ "ok": 1, "boom": [Unserializable value], "after": 2 }')

    // Compact shared DAG (20^6 virtual nodes without a shared node budget)
    let dag: unknown = 0
    for (let level = 0; level < 6; level += 1) {
      dag = Array.from({ length: 20 }, () => dag)
    }
    const dagPreview = preview(dag)
    expect(dagPreview.length).toBeGreaterThan(0)
    expect(dagPreview.length).toBeLessThanOrEqual(501)
  })

  it('formats remaining pattern helpers, primitives, large collections, and deep objects', () => {
    function isPositive(n: unknown) {
      return typeof n === 'number' && n > 0
    }
    expect(preview(P._)).toBe('P._')
    expect(preview(P.finite)).toBe('P.finite')
    expect(preview(P.integer)).toBe('P.integer')
    expect(preview(P.falsy)).toBe('P.falsy')
    expect(preview(P.truthy)).toBe('P.truthy')
    expect(preview(P.literal('ok'))).toBe('P.literal("ok")')
    expect(preview(P.when(isPositive))).toBe('P.when(isPositive)')
    expect(preview(P.when((n) => n === 1))).toBe('P.when([Function])')
    expect(preview(P.instanceOf(Date))).toBe('P.instanceOf(Date)')
    expect(preview(P.exclude('archived'))).toBe('P.exclude("archived")')
    expect(preview(P.optional(P.string))).toBe('P.optional(P.string)')
    expect(preview(P.tuple([P.string, P.rest(P.number)]))).toBe('P.tuple([P.string, P.rest(P.number)])')
    expect(preview(P.nonEmptyArray(P.string))).toBe('P.nonEmptyArray(P.string)')
    expect(preview(P.record(P.string, P.number))).toBe('P.record(P.string, P.number)')
    expect(preview(P.nonEmptyRecord(P.string, P.number))).toBe('P.nonEmptyRecord(P.string, P.number)')
    expect(preview(42n)).toBe('42n')
    expect(preview(Symbol('tok'))).toBe('Symbol(tok)')
    expect(preview(isPositive)).toBe('[Function isPositive]')
    expect(preview(() => 1)).toBe('[Function anonymous]')
    expect(preview(new Map())).toBe('Map(0) {}')
    expect(preview(new Set())).toBe('Set(0) {}')
    expect(preview({})).toBe('{}')

    const largeMap = new Map(Array.from({ length: 25 }, (_, i) => [i, i]))
    expect(preview(largeMap)).toContain('…')
    const largeSet = new Set(Array.from({ length: 25 }, (_, i) => i))
    expect(preview(largeSet)).toContain('…')
    const largeArray = Array.from({ length: 25 }, (_, i) => i)
    expect(preview(largeArray)).toContain('…')
    const largeObj = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${String(i)}`, i]))
    expect(preview(largeObj)).toContain('…')

    const deep = { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } }
    expect(preview(deep)).toContain('[Object]')
  })

  it('reports mismatchPath and reason across optional, tuple rest, record key, symbol key, and non-matching container types', () => {
    const captureMismatch = (pattern: unknown, value: unknown) => {
      try {
        assertMatching(pattern, value)
        throw new Error('expected assertMatching to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(PatternMismatchError)
        return error instanceof PatternMismatchError ? error : undefined
      }
    }

    const optPresentBad = captureMismatch({ name: P.optional(P.string) }, { name: 99 })
    expect(optPresentBad?.mismatchPath).toBe('$.name')

    const optDirectBad = captureMismatch(P.optional(P.number), 'nope')
    expect(optDirectBad?.mismatchPath).toBe('$')

    const selectBad = captureMismatch(P.select('id', P.string), 123)
    expect(selectBad?.mismatchPath).toBe('$')

    const tupleRestBad = captureMismatch(P.tuple([P.string, P.rest(P.number)]), ['ok', 1, 'bad'])
    expect(tupleRestBad?.mismatchPath).toBe('$[2]')

    const tupleTooLong = captureMismatch([P.string], ['ok', 'extra'])
    expect(tupleTooLong?.reason).toContain('expected tuple of length 1')

    const tupleNotArray = captureMismatch([P.string], 'not-array')
    expect(tupleNotArray?.reason).toContain('expected tuple array')

    const arrayNotArray = captureMismatch(P.array(P.string), 'not-array')
    expect(arrayNotArray?.reason).toContain('expected array')

    const recordNotPlain = captureMismatch(P.record(P.string, P.number), [1, 2])
    expect(recordNotPlain?.reason).toContain('expected plain record')

    const recordEmpty = captureMismatch(P.nonEmptyRecord(P.string, P.number), {})
    expect(recordEmpty?.reason).toContain('expected non-empty record')

    const recordKeyBad = captureMismatch(P.record(P.regex(/^ok_/), P.number), { bad: 1 })
    expect(recordKeyBad?.mismatchPath).toBe('$.bad')
    expect(recordKeyBad?.reason).toContain('record key did not match')

    const sym = Symbol('k')
    const symMismatch = captureMismatch({ [sym]: P.number }, { [sym]: 'str' })
    expect(symMismatch?.mismatchPath).toBe('$[Symbol(k)]')

    const nonObjectMismatch = captureMismatch({ a: P.string }, 42)
    expect(nonObjectMismatch?.mismatchPath).toBe('$')

    const fnMismatch = captureMismatch(() => 1, { a: 1 })
    expect(fnMismatch?.mismatchPath).toBe('$')
  })

  it('preserves P.exact(...) context for Map, Set, and union mismatches', () => {
    const captureMismatch = (pattern: unknown, value: unknown) => {
      try {
        assertMatching(pattern, value)
        throw new Error('expected assertMatching to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(PatternMismatchError)
        return error instanceof PatternMismatchError ? error : undefined
      }
    }

    const exactMapExtra = captureMismatch(
      P.exact(P.map(['a', P.number])),
      new Map([
        ['a', 1],
        ['b', 2],
      ]),
    )
    expect(exactMapExtra?.mismatchPath).toBe('$')
    expect(exactMapExtra?.reason).toContain('unexpected extra Map entries in P.exact(...)')

    const exactSetExtra = captureMismatch(P.exact(P.set(1, 2)), new Set([1, 2, 3]))
    expect(exactSetExtra?.mismatchPath).toBe('$')
    expect(exactSetExtra?.reason).toContain('unexpected extra Set values in P.exact(...)')

    const nonMap = captureMismatch(P.map(P.string, P.number), {})
    expect(nonMap?.reason).toContain('expected Map')

    const nonSet = captureMismatch(P.set(P.number), [])
    expect(nonSet?.reason).toContain('expected Set')

    const exactUnion = captureMismatch(P.exact(P.union({ a: 1 }, { b: 2 })), { a: 1, extra: 3 })
    expect(exactUnion?.reason).toContain('P.exact(P.union(')

    // Throwing toJSON nested in Array, Map, or Set must not collapse sibling previews
    const throwingToJson = {
      toJSON() {
        throw new Error('boom')
      },
    }
    expect(preview([{ ok: 1 }, throwingToJson])).toBe('[{ "ok": 1 }, [Unserializable value]]')
    expect(
      preview(
        new Map<string, unknown>([
          ['ok', 1],
          ['bad', throwingToJson],
        ]),
      ),
    ).toBe('Map(2) { "ok" => 1, "bad" => [Unserializable value] }')
    expect(preview(new Set<unknown>(['ok', throwingToJson]))).toBe('Set(2) { "ok", [Unserializable value] }')
    expect(
      preview({
        a: 1,
        get toJSON() {
          throw new Error('boom')
        },
      }),
    ).toBe('[Unserializable value]')
  })
})
