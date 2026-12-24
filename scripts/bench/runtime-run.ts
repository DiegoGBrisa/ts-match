import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { isMatching, P } from 'ts-match-stable'
import { bunBuild } from './bun-build.js'
import { REPO_ROOT, runCapture } from './cli.js'
import { combineRuns, summarize, type RuntimeSummary, type ScenarioSamples } from './runtime-stats.js'

const REPORT_PREFIX = 'ts-match-runtime-report '
const LIST_PREFIX = 'ts-match-runtime-scenarios '

const reportPattern = {
  runtime: P.string,
  rounds: P.number,
  results: P.array({
    scenario: P.string,
    implementation: P.union('native', 'ts-match', 'ts-pattern'),
    nsPerOp: P.array(P.number),
  }),
}

/** Options for one runtime benchmark run. */
export interface RuntimeRunOptions {
  /** Command that runs the bundle: `node` (default), a path to a Node binary, or `bun`. */
  readonly runtime: string
  /** Fresh processes per scenario. */
  readonly processes: number
  /** Measured rounds per process; `undefined` uses the bundle default. */
  readonly rounds: string | undefined
}

/** Combined summaries plus the runtime label printed by the bundle. */
export interface RuntimeRun {
  readonly runtime: string
  readonly summaries: readonly RuntimeSummary[]
}

function lineAfter(output: string, prefix: string): unknown {
  const line = output.split('\n').find((candidate) => candidate.startsWith(prefix))
  return line === undefined ? undefined : JSON.parse(line.slice(prefix.length))
}

function samplesOf(
  report: { readonly results: readonly { scenario: string; implementation: string; nsPerOp: number[] }[] },
  scenario: string,
): ScenarioSamples {
  const of = (implementation: string) =>
    report.results.find((result) => result.scenario === scenario && result.implementation === implementation)?.nsPerOp
  const native = of('native')
  const tsMatch = of('ts-match')
  const tsPattern = of('ts-pattern')
  if (native === undefined || tsMatch === undefined) throw new Error(`"${scenario}" lacks native or ts-match samples`)
  return tsPattern === undefined ? { scenario, native, tsMatch } : { scenario, native, tsMatch, tsPattern }
}

/**
 * Bundles `benchmarks/runtime/main.ts` for Node (dist and ts-pattern inlined),
 * then measures every scenario in `processes` fresh processes each.
 *
 * @param options - Runtime command, process count and rounds.
 */
export async function runRuntimeBenchmark(options: RuntimeRunOptions): Promise<RuntimeRun> {
  const { text } = await bunBuild({
    entrypoints: [join(REPO_ROOT, 'benchmarks/runtime/main.ts')],
    format: 'esm',
    target: 'node',
    minify: false,
  })
  const directory = mkdtempSync(join(tmpdir(), 'ts-match-runtime-'))
  try {
    const bundlePath = join(directory, 'runtime-bench.mjs')
    writeFileSync(bundlePath, text)
    const flags = basename(options.runtime) === 'bun' ? [] : ['--expose-gc']
    const run = (extra: readonly string[]) => {
      const { status, output } = runCapture(options.runtime, [...flags, bundlePath, ...extra])
      if (status !== 0) throw new Error(`runtime benchmark exited with ${status}:\n${output}`)
      return output
    }
    const names = lineAfter(run(['--list']), LIST_PREFIX)
    if (!isMatching(P.array(P.string), names)) throw new Error('runtime benchmark printed no scenario list')
    const roundFlags = options.rounds === undefined ? [] : ['--rounds', options.rounds]
    let runtimeLabel = options.runtime
    const summaries = names.map((scenario) => {
      const runs = Array.from({ length: options.processes }, () => {
        const report = lineAfter(run(['--scenario', scenario, ...roundFlags]), REPORT_PREFIX)
        if (!isMatching(reportPattern, report)) throw new Error(`no valid report for "${scenario}"`)
        runtimeLabel = report.runtime
        return summarize(samplesOf(report, scenario))
      })
      return combineRuns(runs)
    })
    return { runtime: runtimeLabel, summaries }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}
