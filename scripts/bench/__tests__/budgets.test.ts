import { describe, expect, it } from 'vitest'
import { evaluateCeilings, proposeBudget } from '../budgets.js'

const options = { label: 'TS 7 instantiations', lowerHintRatio: 0.85, formatValue: String }

describe('evaluateCeilings', () => {
  it('passes at or under budget without hints when close', () => {
    expect(evaluateCeilings([{ id: 'a', value: 100 }], { a: 100 }, options)).toEqual({ failures: [], hints: [] })
    expect(evaluateCeilings([{ id: 'a', value: 90 }], { a: 100 }, options).hints).toEqual([])
  })

  it('fails over budget', () => {
    const report = evaluateCeilings([{ id: 'a', value: 101 }], { a: 100 }, options)
    expect(report.failures).toEqual(['TS 7 instantiations: "a" measured 101 > budget 100'])
  })

  it('hints to lower a budget that is well above the measurement', () => {
    const report = evaluateCeilings([{ id: 'a', value: 80 }], { a: 100 }, options)
    expect(report.failures).toEqual([])
    expect(report.hints[0]).toMatch(/lower this budget/)
  })

  it('hints on any improvement when lowerHintRatio is 1 (frozen budgets)', () => {
    const report = evaluateCeilings([{ id: 'a', value: 99 }], { a: 100 }, { ...options, lowerHintRatio: 1 })
    expect(report.hints).toHaveLength(1)
  })

  it('fails on unbudgeted scenarios and stale budgets', () => {
    const report = evaluateCeilings([{ id: 'new', value: 1 }], { old: 1 }, options)
    expect(report.failures).toEqual([
      'TS 7 instantiations: "new" has no budget (measured 1); add one',
      'TS 7 instantiations: budget "old" has no scenario; remove it',
    ])
  })
})

describe('proposeBudget', () => {
  it('adds headroom and rounds up to the step', () => {
    expect(proposeBudget(1000, 0.05, 1)).toBe(1050)
    expect(proposeBudget(4, 0.05, 1)).toBe(5)
    expect(proposeBudget(15.79, 1, 0.5)).toBe(32)
    expect(proposeBudget(2.96, 0.35, 0.05)).toBe(4)
  })
})
