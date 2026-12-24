import { asyncScenarios } from './async-scenarios.js'
import { captureScenarios } from './capture-scenarios.js'
import { dispatchScenarios } from './dispatch-scenarios.js'
import { measureScenarios, runtimeChecksum, type RuntimeReport } from './harness.js'
import { patternScenarios } from './pattern-scenarios.js'
import { DEFAULT_ROUNDS, WARMUP_ROUNDS } from './settings.js'
import { wideUnionScenarios } from './wide-union-scenarios.js'

/** Prefix of the JSON line `scripts/bench/runtime.ts` parses. */
const REPORT_PREFIX = 'ts-match-runtime-report '

/** Prefix of the JSON line listing scenario names for `--list`. */
const LIST_PREFIX = 'ts-match-runtime-scenarios '

function flagValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  return index === -1 ? undefined : process.argv[index + 1]
}

const rounds = Number(flagValue('--rounds') ?? DEFAULT_ROUNDS)
if (!Number.isInteger(rounds) || rounds < 1) throw new Error('--rounds must be a positive integer')

const allScenarios = [
  ...dispatchScenarios,
  ...wideUnionScenarios,
  ...patternScenarios,
  ...captureScenarios,
  ...asyncScenarios,
]
if (process.argv.includes('--list')) {
  console.log(`${LIST_PREFIX}${JSON.stringify(allScenarios.map((scenario) => scenario.name))}`)
  process.exit(0)
}

// `--scenario <name>` measures one scenario, so each runs in a fresh process with clean JIT feedback.
const only = flagValue('--scenario')
const scenarios = only === undefined ? allScenarios : allScenarios.filter((scenario) => scenario.name === only)
if (scenarios.length === 0) throw new Error(`unknown scenario: ${String(only)}`)
const results = await measureScenarios(scenarios, rounds, WARMUP_ROUNDS)
const bunVersion = process.versions['bun']
const runtime = bunVersion === undefined ? `node ${process.version}` : `bun ${bunVersion}`
const report: RuntimeReport = { runtime, rounds, results }

console.log(`checksum=${runtimeChecksum()}`)
console.log(`${REPORT_PREFIX}${JSON.stringify(report)}`)
