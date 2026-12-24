import { assertMatching, P } from 'ts-match-stable'
import { evaluateCeilings, proposeBudget } from './budgets.js'
import { exitWithFailures, flagValue, hasFlag, readJsonFile } from './cli.js'
import { CLI_ARGUMENT_OFFSET, JSON_INDENT_SPACES } from '../script-utils.js'
import {
  describeCompiler,
  measureTypeScenarios,
  PINNED_TSC_PATHS,
  type TypeCompiler,
  type TypeMeasurement,
} from './type-measure.js'
import { TYPE_SCENARIOS, type TypeLibrary } from './type-scenarios.js'

const BUDGET_FILE = 'benchmarks/type-budgets.json'
const BUDGET_HEADROOM = 0.05
const KILOBYTES_PER_MEGABYTE = 1024
const TIME_DECIMALS = 2
const MEMORY_DECIMALS = 0
const COLUMN_WIDTHS = [24, 10, 9, 12, 9, 9, 7] as const

const typeBudgetsPattern = {
  policy: P.string,
  lowerHintRatio: P.number,
  '6': P.record(P.string, P.number),
  '7': P.record(P.string, P.number),
}

const integer = (value: number) => value.toLocaleString('en-US')

function row(cells: readonly string[]) {
  return cells.map((cell, index) => cell.padEnd(COLUMN_WIDTHS[index] ?? 0)).join(' ')
}

function printMeasurements(measurements: readonly TypeMeasurement[]) {
  console.log(row(['scenario', 'library', 'compiler', 'instantiations', 'types', 'memory', 'check']))
  for (const { scenario, library, compiler, metrics } of measurements) {
    console.log(
      row([
        scenario,
        library,
        compiler.version,
        integer(metrics.instantiations),
        integer(metrics.types),
        `${(metrics.memoryKb / KILOBYTES_PER_MEGABYTE).toFixed(MEMORY_DECIMALS)} MB`,
        `${metrics.checkSeconds.toFixed(TIME_DECIMALS)}s`,
      ]),
    )
  }
}

function instantiationsFor(measurements: readonly TypeMeasurement[], major: string) {
  return measurements
    .filter((measurement) => measurement.library === 'ts-match' && measurement.compiler.major === major)
    .map((measurement) => ({ id: measurement.scenario, value: measurement.metrics.instantiations }))
}

function checkBudgets(measurements: readonly TypeMeasurement[], compilers: readonly TypeCompiler[]): readonly string[] {
  const budgets = readJsonFile(BUDGET_FILE)
  assertMatching(typeBudgetsPattern, budgets)
  const failures: string[] = []
  for (const compiler of compilers) {
    const major = compiler.major
    if (major !== '6' && major !== '7') continue
    const report = evaluateCeilings(instantiationsFor(measurements, major), budgets[major], {
      label: `TS ${major} instantiations`,
      lowerHintRatio: budgets.lowerHintRatio,
      formatValue: integer,
    })
    for (const hint of report.hints) console.log(`hint: ${hint}`)
    failures.push(...report.failures)
  }
  return failures
}

function proposeBudgets(measurements: readonly TypeMeasurement[], compilers: readonly TypeCompiler[]) {
  const proposal = Object.fromEntries(
    compilers.map((compiler) => [
      compiler.major,
      Object.fromEntries(
        instantiationsFor(measurements, compiler.major).map(({ id, value }) => [
          id,
          proposeBudget(value, BUDGET_HEADROOM, 1),
        ]),
      ),
    ]),
  )
  console.log(JSON.stringify(proposal, undefined, JSON_INDENT_SPACES))
}

const args = process.argv.slice(CLI_ARGUMENT_OFFSET)
const customTsc = flagValue(args, '--tsc')
const compilers = (customTsc === undefined ? PINNED_TSC_PATHS : [customTsc]).map(describeCompiler)
const libraries: readonly TypeLibrary[] = hasFlag(args, '--ts-match-only') ? ['ts-match'] : ['ts-match', 'ts-pattern']
const measurements = await measureTypeScenarios(TYPE_SCENARIOS, compilers, libraries)

printMeasurements(measurements)
if (hasFlag(args, '--propose')) proposeBudgets(measurements, compilers)

const failures = measurements.flatMap(({ scenario, library, compiler, problems }) =>
  problems.map((problem) => `${library}/${scenario} on TS ${compiler.version}: ${problem}`),
)
if (hasFlag(args, '--check')) failures.push(...checkBudgets(measurements, compilers))

exitWithFailures(
  'type benchmark failed',
  failures,
  `Fix the scenario or the type regression. Budgets live in ${BUDGET_FILE}; raising one needs a stated reason (no-cheating "budget").`,
)
if (failures.length === 0) {
  const versions = compilers.map((compiler) => compiler.version).join(', ')
  console.log(`\ntype benchmark ok (${measurements.length} compiles on TypeScript ${versions})`)
}
