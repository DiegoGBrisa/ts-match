import { describe, expect, it } from 'vitest'
import { errorCodes, parseExtendedDiagnostics } from '../type-diagnostics.js'

const TS6_OUTPUT = `Files:                         91
Lines of Library:           42189
Identifiers:                50422
Types:                      34600
Instantiations:             33973
Memory used:               61234K
Assignability cache size:    1200
I/O Read time:              0.01s
Check time:                 0.42s
Total time:                 0.88s`

const TS7_OUTPUT = `benchmarks/types/ts-match/x.ts(7,31): error TS2684: The 'this' context is not assignable.
Files:              91
Types:           71997
Instantiations: 1011345
Memory used:    33154K
Memory allocs:  263828
Check time:     0.300s
Total time:     0.412s`

describe('parseExtendedDiagnostics', () => {
  it('reads TypeScript 6 output', () => {
    expect(parseExtendedDiagnostics(TS6_OUTPUT)).toEqual({
      instantiations: 33973,
      types: 34600,
      memoryKb: 61234,
      checkSeconds: 0.42,
      totalSeconds: 0.88,
    })
  })

  it('reads native TypeScript 7 output after compile errors', () => {
    expect(parseExtendedDiagnostics(TS7_OUTPUT)).toMatchObject({ instantiations: 1011345, types: 71997 })
  })

  it('fails loudly when a metric is missing', () => {
    expect(() => parseExtendedDiagnostics('Files: 3\nTypes: 10')).toThrow(/Instantiations/)
  })
})

describe('errorCodes', () => {
  it('lists distinct sorted codes', () => {
    const output = 'a.ts(1,1): error TS2589: deep\nb.ts(2,2): error TS2322: x\nc.ts(3,3): error TS2589: deep'
    expect(errorCodes(output)).toEqual(['TS2322', 'TS2589'])
  })
})
