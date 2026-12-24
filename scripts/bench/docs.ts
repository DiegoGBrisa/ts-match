import { measureBundles, type BundleMeasurement } from './bundle-measure.js'
import { exitWithFailures, formatForRepository, hasFlag, readRepositoryFile, writeRepositoryFile } from './cli.js'
import { CLI_ARGUMENT_OFFSET } from '../script-utils.js'
import {
  renderBundleSection,
  renderTypesSection,
  replaceBetweenMarkers,
  type BundleResults,
  type TypeCounts,
  type TypeResults,
} from './docs-render.js'
import { describeCompiler, measureTypeScenarios, PINNED_TSC_PATHS, type TypeMeasurement } from './type-measure.js'
import { TYPE_SCENARIOS, type TypeLibrary, type TypeScenario } from './type-scenarios.js'

const TYPES_RESULTS = 'benchmarks/results/types.json'
const BUNDLE_RESULTS = 'benchmarks/results/bundle.json'
const README = 'README.md'

function countsFor(
  measurements: readonly TypeMeasurement[],
  scenario: TypeScenario,
  library: TypeLibrary,
): Record<string, TypeCounts> {
  const rows = measurements.filter((m) => m.scenario === scenario.id && m.library === library)
  return Object.fromEntries(
    rows.map(({ compiler, metrics }) => {
      const known = library === 'ts-match' ? scenario.knownFailures?.[compiler.major]?.code : undefined
      const error = scenario.expectedError === undefined ? known : 'error by design'
      const counts: TypeCounts = { instantiations: metrics.instantiations, types: metrics.types }
      return [compiler.major, error === undefined ? counts : { ...counts, error }]
    }),
  )
}

function typeResults(measurements: readonly TypeMeasurement[]): TypeResults {
  const compilers = Object.fromEntries(measurements.map(({ compiler }) => [compiler.major, compiler.version]))
  const scenarios = TYPE_SCENARIOS.map((scenario) => {
    const row = { name: scenario.id, title: scenario.title, 'ts-match': countsFor(measurements, scenario, 'ts-match') }
    return scenario.tsPattern ? { ...row, 'ts-pattern': countsFor(measurements, scenario, 'ts-pattern') } : row
  })
  return { compilers, scenarios }
}

function bundleResults(measurements: readonly BundleMeasurement[]): BundleResults {
  return {
    bundler: `Bun ${process.versions['bun'] ?? 'unknown'}`,
    bundles: measurements.map(({ id, library, sizes }) => ({ name: `${library} ${id}`, library, entry: id, ...sizes })),
  }
}

const check = hasFlag(process.argv.slice(CLI_ARGUMENT_OFFSET), '--check')
const compilers = PINNED_TSC_PATHS.map(describeCompiler)
const [types, bundles] = await Promise.all([
  measureTypeScenarios(TYPE_SCENARIOS, compilers, ['ts-match', 'ts-pattern']).then(typeResults),
  measureBundles().then(bundleResults),
])

const currentReadme = readRepositoryFile(README) ?? ''
const withTypes = replaceBetweenMarkers(currentReadme, 'types', renderTypesSection(types))
const expected: readonly (readonly [string, string])[] = [
  [TYPES_RESULTS, await formatForRepository(TYPES_RESULTS, JSON.stringify(types))],
  [BUNDLE_RESULTS, await formatForRepository(BUNDLE_RESULTS, JSON.stringify(bundles))],
  [README, await formatForRepository(README, replaceBetweenMarkers(withTypes, 'bundle', renderBundleSection(bundles)))],
]

if (check) {
  const stale = expected.filter(([path, text]) => readRepositoryFile(path) !== text).map(([path]) => path)
  exitWithFailures(
    'benchmark results are stale',
    stale.map((path) => `${path} differs from the measurement`),
    'Run `bun run build && bun run docs:benchmarks` and commit the result. Do not edit these files by hand.',
  )
  if (stale.length === 0) console.log('benchmark results and README tables are up to date')
} else {
  for (const [path, text] of expected) writeRepositoryFile(path, text)
  console.log(`wrote ${expected.map(([path]) => path).join(', ')}`)
}
