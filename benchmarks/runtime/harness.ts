import { performance } from 'node:perf_hooks'
import { NS_PER_MS } from '../benchmark-constants.js'
import { CALIBRATION_GROWTH, CALIBRATION_START, MAX_ITERATIONS, TARGET_SAMPLE_MS } from './settings.js'

/** Runs `iterations` operations and returns a checksum so the work cannot be optimized away. */
export type RuntimeTask = (iterations: number) => number | Promise<number>

/** Implementations measured side by side in one scenario. */
export type RuntimeImplementation = 'native' | 'ts-match' | 'ts-pattern'

/**
 * One runtime scenario: a handwritten native baseline, the ts-match code, and
 * the equivalent ts-pattern code when one exists.
 */
export interface RuntimeScenario {
  readonly name: string
  readonly native: RuntimeTask
  readonly tsMatch: RuntimeTask
  readonly tsPattern?: RuntimeTask
}

/** Nanoseconds per operation for each measured round. */
export interface RuntimeResult {
  readonly scenario: string
  readonly implementation: RuntimeImplementation
  readonly nsPerOp: readonly number[]
}

/** Output printed as one JSON line by `benchmarks/runtime/main.ts`. */
export interface RuntimeReport {
  readonly runtime: string
  readonly rounds: number
  readonly results: readonly RuntimeResult[]
}

let checksum = 0

/** Checksum of every task result; printed so engines keep the measured work. */
export function runtimeChecksum(): number {
  return checksum
}

function tasksOf(scenario: RuntimeScenario): readonly (readonly [RuntimeImplementation, RuntimeTask])[] {
  const tasks: (readonly [RuntimeImplementation, RuntimeTask])[] = [
    ['native', scenario.native],
    ['ts-match', scenario.tsMatch],
  ]
  if (scenario.tsPattern !== undefined) tasks.push(['ts-pattern', scenario.tsPattern])
  return tasks
}

/** Smallest elapsed time used for scaling, so a zero reading cannot divide by zero. */
const MIN_ELAPSED_MS = 0.001

function isCallable(value: unknown): value is () => unknown {
  return typeof value === 'function'
}

const collectGarbage: unknown = Reflect.get(globalThis, 'gc')

/** Runs a task once and returns the elapsed milliseconds; collects garbage first when `--expose-gc` is on. */
async function timeTask(task: RuntimeTask, iterations: number): Promise<number> {
  if (isCallable(collectGarbage)) collectGarbage()
  const start = performance.now()
  const result = await task(iterations)
  const elapsed = performance.now() - start
  checksum = (checksum + result) % Number.MAX_SAFE_INTEGER
  return elapsed
}

/** Finds the iteration count at which one sample of `task` takes about `TARGET_SAMPLE_MS`. */
async function calibrate(task: RuntimeTask): Promise<number> {
  let iterations = CALIBRATION_START
  let elapsed = await timeTask(task, iterations)
  while (elapsed < TARGET_SAMPLE_MS / CALIBRATION_GROWTH && iterations < MAX_ITERATIONS) {
    iterations *= CALIBRATION_GROWTH
    elapsed = await timeTask(task, iterations)
  }
  return Math.min(
    MAX_ITERATIONS,
    Math.max(1, Math.round((iterations * TARGET_SAMPLE_MS) / Math.max(elapsed, MIN_ELAPSED_MS))),
  )
}

/** Rotates the order each round, so no implementation always runs first after a GC or JIT pause. */
function rotate<T>(items: readonly T[], offset: number): readonly T[] {
  const shift = offset % items.length
  return [...items.slice(shift), ...items.slice(0, shift)]
}

/**
 * Measures every scenario: each implementation gets its own iteration count
 * (about `TARGET_SAMPLE_MS` per sample), runs warm-up rounds, then `rounds`
 * measured rounds in which the implementations run back to back in rotating order.
 *
 * @param scenarios - Scenarios to measure.
 * @param rounds - Measured rounds per implementation.
 * @param warmupRounds - Unmeasured rounds before measuring.
 */
export async function measureScenarios(
  scenarios: readonly RuntimeScenario[],
  rounds: number,
  warmupRounds: number,
): Promise<readonly RuntimeResult[]> {
  const results: RuntimeResult[] = []
  for (const scenario of scenarios) {
    const tasks = tasksOf(scenario)
    const iterations = new Map<RuntimeTask, number>()
    for (const [, task] of tasks) iterations.set(task, await calibrate(task))
    const countOf = (task: RuntimeTask) => iterations.get(task) ?? 1
    for (let round = 0; round < warmupRounds; round += 1) {
      for (const [, task] of tasks) await timeTask(task, countOf(task))
    }
    const samples = new Map<RuntimeImplementation, number[]>(tasks.map(([implementation]) => [implementation, []]))
    for (let round = 0; round < rounds; round += 1) {
      for (const [implementation, task] of rotate(tasks, round)) {
        const elapsed = await timeTask(task, countOf(task))
        samples.get(implementation)?.push((elapsed * NS_PER_MS) / countOf(task))
      }
    }
    for (const [implementation, nsPerOp] of samples) results.push({ scenario: scenario.name, implementation, nsPerOp })
  }
  return results
}
