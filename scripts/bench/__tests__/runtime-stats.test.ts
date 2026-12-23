import { describe, expect, it } from 'vitest'
import { combineRuns, evaluateRuntime, median, pairedRatio, summarize, type RuntimeSummary } from '../runtime-stats.js'

const budgets = { maxSlowdownVsTsPattern: 1.05, lowerHintRatio: 0.5, budgets: { dispatch: 10, tuple: 10 } }

function summary(scenario: string, ratio: number, vsTsPattern?: number): RuntimeSummary {
  const base = { scenario, nativeNs: 1, tsMatchNs: ratio, ratio: { median: ratio, min: ratio, max: ratio } }
  if (vsTsPattern === undefined) return base
  return {
    ...base,
    tsPatternNs: ratio / vsTsPattern,
    vsTsPattern: { median: vsTsPattern, min: vsTsPattern, max: vsTsPattern },
  }
}

describe('median and pairedRatio', () => {
  it('takes the middle value', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(3)
    expect(() => median([])).toThrow()
  })

  it('pairs samples per round', () => {
    expect(pairedRatio([10, 20, 30], [5, 5, 10])).toEqual({ median: 3, min: 2, max: 4 })
    expect(() => pairedRatio([1], [1, 2])).toThrow()
  })
})

describe('summarize and combineRuns', () => {
  it('summarizes native, ts-match and ts-pattern samples', () => {
    const result = summarize({ scenario: 's', native: [1, 2, 1], tsMatch: [2, 4, 3], tsPattern: [4, 4, 4] })
    expect(result).toMatchObject({ nativeNs: 1, tsMatchNs: 3, tsPatternNs: 4 })
    expect(result.ratio.median).toBe(2)
    expect(result.vsTsPattern?.median).toBe(0.75)
  })

  it('takes the median of process medians and their range', () => {
    const combined = combineRuns([summary('s', 4, 1.1), summary('s', 2, 0.9), summary('s', 3, 1)])
    expect(combined.ratio).toEqual({ median: 3, min: 2, max: 4 })
    expect(combined.vsTsPattern).toEqual({ median: 1, min: 0.9, max: 1.1 })
  })
})

describe('evaluateRuntime', () => {
  it('passes within budgets and the ts-pattern margin', () => {
    const report = evaluateRuntime([summary('dispatch', 9, 1.04), summary('tuple', 9)], budgets, [])
    expect(report).toEqual({ failures: [], hints: [] })
  })

  it('fails when slower than ts-pattern beyond the margin', () => {
    const report = evaluateRuntime([summary('dispatch', 9, 1.2), summary('tuple', 9)], budgets, [])
    expect(report.failures[0]).toMatch(/"dispatch": ts-match ÷ ts-pattern 1.20x/)
  })

  it('lets a listed exception up to its cap, and hints once it is no longer slower', () => {
    const exceptions = [{ scenario: 'dispatch', maxSlowdown: 1.3, reason: 'tracked' }]
    expect(evaluateRuntime([summary('dispatch', 9, 1.2), summary('tuple', 9)], budgets, exceptions).failures).toEqual(
      [],
    )
    expect(
      evaluateRuntime([summary('dispatch', 9, 1.4), summary('tuple', 9)], budgets, exceptions).failures[0],
    ).toMatch(/exception allows 1.30x/)
    expect(evaluateRuntime([summary('dispatch', 9, 1), summary('tuple', 9)], budgets, exceptions).hints[0]).toMatch(
      /remove it from the exceptions/,
    )
  })

  it('fails on a ratio over budget and on stale exceptions', () => {
    const exceptions = [{ scenario: 'gone', maxSlowdown: 2, reason: 'old' }]
    const report = evaluateRuntime([summary('dispatch', 11, 1), summary('tuple', 3)], budgets, exceptions)
    expect(report.failures).toEqual([
      'ts-match ÷ native: "dispatch" measured 11.00x > budget 10.00x',
      'exception "gone" has no ts-pattern comparison; remove it',
    ])
    expect(report.hints[0]).toMatch(/"tuple" measured 3.00x, budget 10.00x: lower this budget/)
  })
})
