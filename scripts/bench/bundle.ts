import { assertMatching, P } from 'ts-match-stable'
import { evaluateCeilings, type CeilingMeasurement } from './budgets.js'
import { measureBundles, type BundleMeasurement, type BundleSizes } from './bundle-measure.js'
import { exitWithFailures, hasFlag, readJsonFile } from './cli.js'
import { CLI_ARGUMENT_OFFSET, JSON_INDENT_SPACES } from '../script-utils.js'

const BUDGET_FILE = 'benchmarks/bundle-budgets.json'
const ID_WIDTH = 50
const LIBRARY_WIDTH = 11
const SIZE_WIDTH = 10
const METRICS: readonly (keyof BundleSizes)[] = ['minified', 'gzip', 'brotli']

const sizesPattern = { minified: P.number, gzip: P.number, brotli: P.number }
const bundleBudgetsPattern = { policy: P.string, lowerHintRatio: P.number, budgets: P.record(P.string, sizesPattern) }

const bytes = (value: number) => `${value.toLocaleString('en-US')} B`

function printMeasurements(measurements: readonly BundleMeasurement[]) {
  const header = [
    'bundle'.padEnd(ID_WIDTH),
    'library'.padEnd(LIBRARY_WIDTH),
    ...METRICS.map((m) => m.padStart(SIZE_WIDTH)),
  ]
  console.log(header.join(' '))
  for (const { id, library, sizes } of measurements) {
    const cells = METRICS.map((metric) => String(sizes[metric]).padStart(SIZE_WIDTH))
    console.log([id.padEnd(ID_WIDTH), library.padEnd(LIBRARY_WIDTH), ...cells].join(' '))
  }
}

/** Flattens `{ id: { gzip: n } }` into `"id (gzip)": n` so one ceiling check covers every metric. */
function flatten(entries: readonly (readonly [string, BundleSizes])[]): CeilingMeasurement[] {
  return entries.flatMap(([id, sizes]) => METRICS.map((metric) => ({ id: `${id} (${metric})`, value: sizes[metric] })))
}

function checkBudgets(measurements: readonly BundleMeasurement[]): readonly string[] {
  const file = readJsonFile(BUDGET_FILE)
  assertMatching(bundleBudgetsPattern, file)
  const own = measurements.filter((measurement) => measurement.library === 'ts-match')
  const budgets = Object.fromEntries(
    flatten(Object.entries(file.budgets)).map((budget) => [budget.id, budget.value] as const),
  )
  const report = evaluateCeilings(flatten(own.map((m) => [m.id, m.sizes] as const)), budgets, {
    label: 'bundle',
    lowerHintRatio: file.lowerHintRatio,
    formatValue: bytes,
  })
  for (const hint of report.hints) console.log(`hint: ${hint}`)
  return report.failures
}

function proposeBudgets(measurements: readonly BundleMeasurement[]) {
  const own = measurements.filter((measurement) => measurement.library === 'ts-match')
  console.log(JSON.stringify(Object.fromEntries(own.map((m) => [m.id, m.sizes])), undefined, JSON_INDENT_SPACES))
}

const args = process.argv.slice(CLI_ARGUMENT_OFFSET)
const measurements = await measureBundles()
printMeasurements(measurements)
if (hasFlag(args, '--propose')) proposeBudgets(measurements)

const failures = measurements.flatMap(({ id, problems }) => problems.map((problem) => `${id}: ${problem}`))
if (hasFlag(args, '--check')) failures.push(...checkBudgets(measurements))

exitWithFailures(
  'bundle benchmark failed',
  failures,
  `Find what grew with \`bun build --minify --metafile\`. Budgets live in ${BUDGET_FILE}; raising one needs a stated reason (no-cheating "budget").`,
)
if (failures.length === 0) console.log(`\nbundle benchmark ok (${measurements.length} bundles)`)
