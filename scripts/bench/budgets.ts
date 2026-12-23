/** One measured value checked against a ceiling. */
export interface CeilingMeasurement {
  readonly id: string
  readonly value: number
}

/** Outcome of comparing measurements against a map of ceilings. */
export interface CeilingReport {
  readonly failures: readonly string[]
  readonly hints: readonly string[]
}

/** Options that describe the metric for messages and the hint threshold. */
export interface CeilingOptions {
  /** Human label used in messages, for example `TS 7 instantiations`. */
  readonly label: string
  /**
   * A measurement at or below `budget * lowerHintRatio` prints a "lower this budget" hint.
   * Use `1` to hint on any improvement (frozen budgets).
   */
  readonly lowerHintRatio: number
  /** Formats values for messages. */
  readonly formatValue: (value: number) => string
}

/**
 * Compares measurements with their budgets.
 *
 * Every measurement needs a budget and every budget needs a measurement, so
 * renamed or deleted scenarios cannot leave a stale budget behind.
 *
 * @param measurements - Measured values keyed by scenario id.
 * @param budgets - Maximum allowed value per scenario id.
 * @param options - Message label, formatter and hint threshold.
 * @returns Failures (over budget, missing, stale) and lower-the-budget hints.
 */
export function evaluateCeilings(
  measurements: readonly CeilingMeasurement[],
  budgets: Readonly<Record<string, number>>,
  options: CeilingOptions,
): CeilingReport {
  const failures: string[] = []
  const hints: string[] = []
  const measuredIds = new Set(measurements.map((measurement) => measurement.id))
  const show = options.formatValue

  for (const { id, value } of measurements) {
    const budget = budgets[id]
    if (budget === undefined) {
      failures.push(`${options.label}: "${id}" has no budget (measured ${show(value)}); add one`)
    } else if (value > budget) {
      failures.push(`${options.label}: "${id}" measured ${show(value)} > budget ${show(budget)}`)
    } else if (value < budget && value <= budget * options.lowerHintRatio) {
      hints.push(`${options.label}: "${id}" measured ${show(value)}, budget ${show(budget)}: lower this budget`)
    }
  }
  for (const id of Object.keys(budgets)) {
    if (!measuredIds.has(id)) failures.push(`${options.label}: budget "${id}" has no scenario; remove it`)
  }
  return { failures, hints }
}

/**
 * Proposes a budget for a measured value: `value * (1 + headroom)`, rounded up.
 *
 * @param value - Measured value.
 * @param headroom - Fraction of slack, for example `0.05`.
 * @param step - Rounding step, for example `1` for counts or `0.05` for ratios.
 */
export function proposeBudget(value: number, headroom: number, step: number): number {
  const steps = Math.ceil((value * (1 + headroom)) / step - Number.EPSILON)
  return Number((steps * step).toFixed(Math.max(0, -Math.floor(Math.log10(step)))))
}
