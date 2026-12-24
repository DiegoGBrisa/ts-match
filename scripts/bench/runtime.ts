import { writeFileSync } from 'node:fs'
import { assertMatching, P } from 'ts-match-stable'
import { proposeBudget } from './budgets.js'
import { exitWithFailures, flagValue, hasFlag, readJsonFile } from './cli.js'
import { CLI_ARGUMENT_OFFSET, JSON_INDENT_SPACES } from '../script-utils.js'
import { runRuntimeBenchmark } from './runtime-run.js'
import { evaluateRuntime, formatRatio, type RuntimeBudgets, type RuntimeSummary, type Spread } from './runtime-stats.js'

const BUDGET_FILE = 'benchmarks/runtime-budgets.json'
const EXCEPTIONS_FILE = 'benchmarks/runtime-exceptions.json'
const DEFAULT_PROCESSES = 3
const RATIO_HEADROOM = 1
const RATIO_STEP = 0.5
const NS_DECIMALS = 1
const WIDTHS = [32, 10, 10, 26, 9, 22] as const

const runtimeBudgetsPattern = {
  policy: P.string,
  maxSlowdownVsTsPattern: P.number,
  lowerHintRatio: P.number,
  budgets: P.record(P.string, P.number),
}
const exceptionsPattern = {
  policy: P.string,
  exceptions: P.array({ scenario: P.string, maxSlowdown: P.number, reason: P.string }),
}

const spread = (value: Spread) => `${formatRatio(value.median)} (${formatRatio(value.min)}–${formatRatio(value.max)})`

function printSummaries(summaries: readonly RuntimeSummary[], budgets: Readonly<Record<string, number>>) {
  const line = (cells: readonly string[]) => cells.map((cell, index) => cell.padEnd(WIDTHS[index] ?? 0)).join(' ')
  console.log(line(['scenario', 'native', 'ts-match', 'ts-match ÷ native', 'budget', 'ts-match ÷ ts-pattern']))
  for (const summary of summaries) {
    const budget = budgets[summary.scenario]
    console.log(
      line([
        summary.scenario,
        `${summary.nativeNs.toFixed(NS_DECIMALS)}ns`,
        `${summary.tsMatchNs.toFixed(NS_DECIMALS)}ns`,
        spread(summary.ratio),
        budget === undefined ? '-' : formatRatio(budget),
        summary.vsTsPattern === undefined ? '-' : spread(summary.vsTsPattern),
      ]),
    )
  }
}

function gate(summaries: readonly RuntimeSummary[], budgets: RuntimeBudgets, reportOnly: boolean) {
  const exceptionsFile = readJsonFile(EXCEPTIONS_FILE)
  assertMatching(exceptionsPattern, exceptionsFile)
  const { failures, hints } = evaluateRuntime(summaries, budgets, exceptionsFile.exceptions)
  for (const hint of hints) console.log(`hint: ${hint}`)
  if (reportOnly) {
    for (const failure of failures) console.log(`report-only: ${failure}`)
    console.log(`\nruntime benchmark: ${failures.length} finding(s), reported without failing (--report-only)`)
    return
  }
  exitWithFailures(
    'runtime benchmark failed',
    failures,
    `Rerun to rule out noise, then profile the scenario. Budgets: ${BUDGET_FILE}; exceptions: ${EXCEPTIONS_FILE} (may only shrink).`,
  )
  if (failures.length === 0) console.log(`\nruntime benchmark ok (${summaries.length} scenarios)`)
}

const args = process.argv.slice(CLI_ARGUMENT_OFFSET)
const budgetsFile = readJsonFile(BUDGET_FILE)
assertMatching(runtimeBudgetsPattern, budgetsFile)

const processes = Number(flagValue(args, '--processes') ?? DEFAULT_PROCESSES)
if (!Number.isInteger(processes) || processes < 1) throw new Error('--processes must be a positive integer')
const { runtime, summaries } = await runRuntimeBenchmark({
  runtime: flagValue(args, '--runtime') ?? 'node',
  processes,
  rounds: flagValue(args, '--rounds'),
})

console.log(`runtime=${runtime} processes=${processes} (median of per-process medians; range across processes)`)
printSummaries(summaries, budgetsFile.budgets)

const jsonPath = flagValue(args, '--json')
if (jsonPath !== undefined)
  writeFileSync(jsonPath, `${JSON.stringify({ runtime, summaries }, undefined, JSON_INDENT_SPACES)}\n`)
if (hasFlag(args, '--propose')) {
  const proposal = summaries.map((summary) => [
    summary.scenario,
    proposeBudget(summary.ratio.median, RATIO_HEADROOM, RATIO_STEP),
  ])
  console.log(JSON.stringify(Object.fromEntries(proposal), undefined, JSON_INDENT_SPACES))
}
if (hasFlag(args, '--check')) gate(summaries, budgetsFile, hasFlag(args, '--report-only'))
