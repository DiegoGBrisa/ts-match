import { describe, expect, it } from 'vitest'
import { isToolingInput } from '../bundle-entries.js'
import { measureText } from '../bundle-measure.js'
import { compileProblems } from '../type-measure.js'
import type { TypeScenario } from '../type-scenarios.js'

const plain: TypeScenario = { id: 'plain', title: 'Plain', tsPattern: true }
const expected: TypeScenario = {
  id: 'error',
  title: 'Error',
  tsPattern: true,
  expectedError: { 'ts-match': 'ts-match: match is not exhaustive', 'ts-pattern': 'NonExhaustiveError' },
}
const known: TypeScenario = {
  id: 'deep',
  title: 'Deep',
  tsPattern: false,
  knownFailures: { '6': { code: 'TS2589', reason: 'deep' } },
}

describe('compileProblems', () => {
  it('requires a clean compile by default', () => {
    expect(compileProblems(plain, 'ts-match', '7', 0, '')).toEqual([])
    expect(compileProblems(plain, 'ts-match', '7', 2, 'x.ts(1,1): error TS2322: no')[0]).toMatch(
      /unexpected compile errors/,
    )
  })

  it('requires the expected error text per library', () => {
    expect(compileProblems(expected, 'ts-pattern', '7', 2, 'NonExhaustiveError<...>')).toEqual([])
    expect(compileProblems(expected, 'ts-match', '7', 0, '')[0]).toMatch(/expected a compile error/)
  })

  it('expects known failures on their major only, and reports when they are fixed', () => {
    expect(compileProblems(known, 'ts-match', '6', 2, 'a.ts(1,1): error TS2589: deep')).toEqual([])
    expect(compileProblems(known, 'ts-match', '6', 0, '')[0]).toMatch(/is fixed on TS 6/)
    expect(compileProblems(known, 'ts-match', '7', 0, '')).toEqual([])
  })
})

describe('bundle helpers', () => {
  it('measures empty output as zero bytes', () => {
    expect(measureText('')).toEqual({ minified: 0, gzip: 0, brotli: 0 })
    expect(measureText('export const a = 1').minified).toBe(18)
  })

  it('recognizes eslint and CLI modules in ESM and CommonJS builds', () => {
    expect(isToolingInput('../../repo/dist/eslint/index.js')).toBe(true)
    expect(isToolingInput('dist-cjs/cli/bin.js')).toBe(true)
    expect(isToolingInput('dist/match/index.js')).toBe(false)
  })
})
