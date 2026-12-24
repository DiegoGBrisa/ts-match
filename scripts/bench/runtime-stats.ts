import { evaluateCeilings, type CeilingReport } from './budgets.js'

const HALF = 2
const RATIO_DECIMALS = 2

/** Median and range of a set of samples. */
export interface Spread {
  readonly median: number
  readonly min: number
  readonly max: number
}

/** Per-round samples (ns/op) of one scenario's implementations. */
export interface ScenarioSamples {
  readonly scenario: string
  readonly native: readonly number[]
  readonly tsMatch: readonly number[]
  readonly tsPattern?: readonly number[]
}

/** Summary of one scenario: medians and the ratios the gates use. */
export interface RuntimeSummary {
  readonly scenario: string
  readonly nativeNs: number
  readonly tsMatchNs: number
  readonly tsPatternNs?: number
  /** ts-match ÷ native, paired per round. */
  readonly ratio: Spread
  /** ts-match ÷ ts-pattern, paired per round. */
  readonly vsTsPattern?: Spread
}

/** `benchmarks/runtime-budgets.json`. */
export interface RuntimeBudgets {
  readonly maxSlowdownVsTsPattern: number
  readonly lowerHintRatio: number
  readonly budgets: Readonly<Record<string, number>>
}

/** One entry of `benchmarks/runtime-exceptions.json`, a list that may only shrink. */
export interface RuntimeException {
  readonly scenario: string
  readonly maxSlowdown: number
  readonly reason: string
}

/** Median of a non-empty list (upper median for even lengths). */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right)
  const value = sorted[Math.floor(sorted.length / HALF)]
  if (value === undefined) throw new Error('median needs at least one value')
  return value
}

/** Median and range of `numerator[i] / denominator[i]` over rounds. */
export function pairedRatio(numerator: readonly number[], denominator: readonly number[]): Spread {
  if (numerator.length === 0 || numerator.length !== denominator.length) {
    throw new Error(`paired ratio needs equal, non-empty sample lists (${numerator.length} vs ${denominator.length})`)
  }
  const ratios = numerator.map((value, index) => value / (denominator[index] ?? Number.NaN))
  return { median: median(ratios), min: Math.min(...ratios), max: Math.max(...ratios) }
}

/** Summarizes one scenario's samples. */
export function summarize(samples: ScenarioSamples): RuntimeSummary {
  const base = {
    scenario: samples.scenario,
    nativeNs: median(samples.native),
    tsMatchNs: median(samples.tsMatch),
    ratio: pairedRatio(samples.tsMatch, samples.native),
  }
  if (samples.tsPattern === undefined) return base
  return {
    ...base,
    tsPatternNs: median(samples.tsPattern),
    vsTsPattern: pairedRatio(samples.tsMatch, samples.tsPattern),
  }
}

/** Formats a ratio as `1.23x`. */
export function formatRatio(value: number): string {
  return `${value.toFixed(RATIO_DECIMALS)}x`
}

function tsPatternFindings(
  summaries: readonly RuntimeSummary[],
  budgets: RuntimeBudgets,
  exceptions: readonly RuntimeException[],
): CeilingReport {
  const failures: string[] = []
  const hints: string[] = []
  const compared = new Map(summaries.map((summary) => [summary.scenario, summary.vsTsPattern]))
  for (const exception of exceptions) {
    if (compared.get(exception.scenario) === undefined) {
      failures.push(`exception "${exception.scenario}" has no ts-pattern comparison; remove it`)
    }
  }
  for (const { scenario, vsTsPattern } of summaries) {
    if (vsTsPattern === undefined) continue
    const exception = exceptions.find((candidate) => candidate.scenario === scenario)
    const limit = exception?.maxSlowdown ?? budgets.maxSlowdownVsTsPattern
    const measured = `${formatRatio(vsTsPattern.median)} (${formatRatio(vsTsPattern.min)}–${formatRatio(vsTsPattern.max)})`
    if (vsTsPattern.median > limit) {
      const rule = exception === undefined ? 'ts-match must not be slower than ts-pattern beyond' : 'exception allows'
      failures.push(`"${scenario}": ts-match ÷ ts-pattern ${measured}; ${rule} ${formatRatio(limit)}`)
    } else if (exception !== undefined && vsTsPattern.median <= budgets.maxSlowdownVsTsPattern) {
      hints.push(`"${scenario}" is no longer slower than ts-pattern (${measured}): remove it from the exceptions`)
    }
  }
  return { failures, hints }
}

/**
 * Applies the runtime gates.
 *
 * - ts-match ÷ native per scenario must stay at or under its budget.
 * - ts-match ÷ ts-pattern must stay at or under `maxSlowdownVsTsPattern`,
 *   except for listed scenarios, which have their own cap.
 *
 * @param summaries - Scenario summaries from one run.
 * @param budgets - Ratio budgets.
 * @param exceptions - Scenarios allowed to be slower than ts-pattern.
 */
export function evaluateRuntime(
  summaries: readonly RuntimeSummary[],
  budgets: RuntimeBudgets,
  exceptions: readonly RuntimeException[],
): CeilingReport {
  const ratios = evaluateCeilings(
    summaries.map((summary) => ({ id: summary.scenario, value: summary.ratio.median })),
    budgets.budgets,
    { label: 'ts-match ÷ native', lowerHintRatio: budgets.lowerHintRatio, formatValue: formatRatio },
  )
  const versus = tsPatternFindings(summaries, budgets, exceptions)
  return { failures: [...ratios.failures, ...versus.failures], hints: [...ratios.hints, ...versus.hints] }
}

function spreadOfMedians(spreads: readonly Spread[]): Spread {
  const medians = spreads.map((spread) => spread.median)
  return { median: median(medians), min: Math.min(...medians), max: Math.max(...medians) }
}

/**
 * Combines one scenario's summaries from several processes: medians of the
 * per-process medians, with the range across processes as the spread.
 *
 * @param runs - Summaries of the same scenario, one per process.
 */
export function combineRuns(runs: readonly RuntimeSummary[]): RuntimeSummary {
  const [first] = runs
  if (first === undefined) throw new Error('combineRuns needs at least one run')
  const base = {
    scenario: first.scenario,
    nativeNs: median(runs.map((run) => run.nativeNs)),
    tsMatchNs: median(runs.map((run) => run.tsMatchNs)),
    ratio: spreadOfMedians(runs.map((run) => run.ratio)),
  }
  const tsPatternNs = runs.flatMap((run) => (run.tsPatternNs === undefined ? [] : [run.tsPatternNs]))
  const versus = runs.flatMap((run) => (run.vsTsPattern === undefined ? [] : [run.vsTsPattern]))
  if (tsPatternNs.length === 0 || versus.length === 0) return base
  return { ...base, tsPatternNs: median(tsPatternNs), vsTsPattern: spreadOfMedians(versus) }
}
