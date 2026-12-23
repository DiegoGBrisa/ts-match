import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { REPO_ROOT, runCapture } from './cli.js'
import { errorCodes, parseExtendedDiagnostics, type TypeMetrics } from './type-diagnostics.js'
import { scenarioLibraries, scenarioPath, type TypeLibrary, type TypeScenario } from './type-scenarios.js'

const OUTPUT_EXCERPT_CHARS = 600
const PARALLEL_SHARE = 2

/** A `tsc` binary and the major version its budgets are keyed by. */
export interface TypeCompiler {
  readonly major: string
  readonly version: string
  readonly tscPath: string
}

/** One scenario compiled by one compiler. */
export interface TypeMeasurement {
  readonly scenario: string
  readonly library: TypeLibrary
  readonly compiler: TypeCompiler
  readonly metrics: TypeMetrics
  /** Expectation mismatches: unexpected errors, missing expected errors, fixed known failures. */
  readonly problems: readonly string[]
}

/** The repository's pinned compilers: TypeScript 6 (`typescript`) and the native 7 (`typescript-7`). */
export const PINNED_TSC_PATHS: readonly string[] = [
  join(REPO_ROOT, 'node_modules/typescript/bin/tsc'),
  join(REPO_ROOT, 'node_modules/typescript-7/bin/tsc'),
]

/**
 * Reads a compiler's version with `tsc --version`.
 *
 * @param tscPath - Path of a `tsc` entry script.
 */
export function describeCompiler(tscPath: string): TypeCompiler {
  const { output } = runCapture('node', [tscPath, '--version'])
  const version = /Version (\d+\.\d+\.\S+)/.exec(output)?.[1]
  const major = version?.split('.')[0]
  if (version === undefined || major === undefined) throw new Error(`cannot read the version of ${tscPath}: ${output}`)
  return { major, version, tscPath }
}

function runNode(args: readonly string[]): Promise<{ readonly status: number; readonly output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [...args], { cwd: REPO_ROOT })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.on('error', reject)
    child.on('close', (status) => resolve({ status: status ?? 1, output }))
  })
}

/**
 * Lists expectation mismatches for one compile.
 *
 * @param scenario - Scenario metadata.
 * @param library - Library the compiled file uses.
 * @param major - Compiler major, for `knownFailures`.
 * @param status - `tsc` exit status.
 * @param output - `tsc` output.
 */
export function compileProblems(
  scenario: TypeScenario,
  library: TypeLibrary,
  major: string,
  status: number,
  output: string,
): readonly string[] {
  const excerpt = output.split('\nFiles:')[0]?.slice(0, OUTPUT_EXCERPT_CHARS) ?? ''
  const expectedText = scenario.expectedError?.[library]
  if (expectedText !== undefined) {
    if (status !== 0 && output.includes(expectedText)) return []
    return [`expected a compile error containing "${expectedText}"; got exit ${status}: ${excerpt}`]
  }
  const known = library === 'ts-match' ? scenario.knownFailures?.[major] : undefined
  if (known !== undefined) {
    if (status !== 0 && errorCodes(output).includes(known.code)) return []
    if (status === 0) return [`known failure ${known.code} is fixed on TS ${major}; remove it from knownFailures`]
    return [`expected known failure ${known.code} on TS ${major}; got: ${excerpt}`]
  }
  return status === 0 ? [] : [`unexpected compile errors: ${excerpt}`]
}

async function measureOne(
  scenario: TypeScenario,
  library: TypeLibrary,
  compiler: TypeCompiler,
  configDirectory: string,
): Promise<TypeMeasurement> {
  const configPath = join(configDirectory, `${library}-${scenario.id}-${compiler.major}.json`)
  const config = {
    extends: join(REPO_ROOT, 'tsconfig.type-bench.json'),
    files: [join(REPO_ROOT, scenarioPath(library, scenario.id))],
  }
  writeFileSync(configPath, JSON.stringify(config))
  const { status, output } = await runNode([
    compiler.tscPath,
    '-p',
    configPath,
    '--extendedDiagnostics',
    '--pretty',
    'false',
  ])
  return {
    scenario: scenario.id,
    library,
    compiler,
    metrics: parseExtendedDiagnostics(output),
    problems: compileProblems(scenario, library, compiler.major, status, output),
  }
}

async function runPool<T>(jobs: readonly (() => Promise<T>)[], concurrency: number): Promise<readonly T[]> {
  const results: T[] = []
  let next = 0
  async function worker(): Promise<void> {
    while (next < jobs.length) {
      const index = next
      next += 1
      const job = jobs[index]
      if (job !== undefined) results[index] = await job()
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker))
  return results
}

/**
 * Compiles every scenario (for each library it has) with every compiler.
 *
 * Runs several `tsc` processes in parallel: instantiation and type counts do
 * not depend on load, while memory and time are only reported.
 *
 * @param scenarios - Scenarios to compile.
 * @param compilers - Compilers to run.
 * @param libraries - Libraries to include.
 */
export async function measureTypeScenarios(
  scenarios: readonly TypeScenario[],
  compilers: readonly TypeCompiler[],
  libraries: readonly TypeLibrary[],
): Promise<readonly TypeMeasurement[]> {
  const configDirectory = mkdtempSync(join(tmpdir(), 'ts-match-type-bench-'))
  try {
    const jobs = scenarios.flatMap((scenario) =>
      scenarioLibraries(scenario)
        .filter((library) => libraries.includes(library))
        .flatMap((library) =>
          compilers.map((compiler) => () => measureOne(scenario, library, compiler, configDirectory)),
        ),
    )
    return await runPool(jobs, Math.max(1, Math.floor(availableParallelism() / PARALLEL_SHARE)))
  } finally {
    rmSync(configDirectory, { recursive: true, force: true })
  }
}
