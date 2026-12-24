/**
 * Runs planned steps as a dependency graph: a step starts once its dependencies passed, at most
 * `concurrency` at a time, the longest remaining chain first. An exclusive step runs alone once
 * nothing else can run. Each step's output goes to its log.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { closeSync, openSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import type { RunOptions } from './arguments.js'
import { readJsonFile, readStepCache, stepFingerprint, stepOutputsExist, writeStepCache } from './cache.js'
import type { PlannedStep } from './plan.js'
import { listRepositoryFiles } from './repository-files.js'
import { REPORT_FILE, logPath, reportDurations, type StepReport } from './report.js'
import type { CheckStep, StepCommand } from './step-model.js'

/** Assumed duration of a step with no previous report, for ordering only. */
const UNKNOWN_DURATION_MS = 1000

/** Children in flight, so an interrupt can stop them. */
export const runningChildren = new Set<ChildProcess>()

interface CommandResult {
  readonly exitCode: number | null
  readonly interrupted: boolean
}

function runCommand(command: StepCommand, logFd: number) {
  const [executable, ...args] = command
  return new Promise<CommandResult>((resolve) => {
    const child = spawn(executable, args, { stdio: ['ignore', logFd, logFd] })
    runningChildren.add(child)
    child.on('error', (error) => {
      runningChildren.delete(child)
      process.stderr.write(`check: could not start ${executable}: ${error.message}\n`)
      resolve({ exitCode: null, interrupted: false })
    })
    child.on('close', (code, signal) => {
      runningChildren.delete(child)
      resolve({ exitCode: code, interrupted: signal === 'SIGINT' || signal === 'SIGTERM' })
    })
  })
}

async function runCommands(step: CheckStep, commands: readonly StepCommand[]) {
  const fd = openSync(logPath(step.id), 'w')
  let result: CommandResult = { exitCode: 0, interrupted: false }
  try {
    for (const command of commands) {
      result = await runCommand(command, fd)
      if (result.exitCode !== 0) break
    }
  } finally {
    closeSync(fd)
  }
  return result
}

/** Longest remaining chain through each step, from the previous run's durations. */
function criticalPaths(planned: readonly PlannedStep[], durations: ReadonlyMap<string, number>) {
  const dependents = new Map<string, string[]>()
  for (const { step } of planned) {
    for (const dependency of step.dependsOn ?? []) {
      dependents.set(dependency, [...(dependents.get(dependency) ?? []), step.id])
    }
  }
  const memo = new Map<string, number>()
  const length = (id: string): number => {
    const known = memo.get(id)
    if (known !== undefined) return known
    const after = Math.max(0, ...(dependents.get(id) ?? []).map(length))
    const total = (durations.get(id) ?? UNKNOWN_DURATION_MS) + after
    memo.set(id, total)
    return total
  }
  return new Map(planned.map(({ step }) => [step.id, length(step.id)]))
}

export interface Execution {
  readonly reports: ReadonlyMap<string, StepReport>
  readonly interrupted: boolean
}

type ReportFields = Omit<StepReport, 'id' | 'log'>

/** One run of the graph: what is pending, active and done. */
class StepGraphRun {
  readonly reports = new Map<string, StepReport>()
  interrupted = false
  private readonly pending: Map<string, PlannedStep>
  private readonly active = new Map<string, Promise<void>>()
  private readonly plannedIds: ReadonlySet<string>
  private readonly fingerprints = new Map<string, string>()
  private readonly exclusiveIds: ReadonlySet<string>

  constructor(
    planned: readonly PlannedStep[],
    private readonly options: Pick<RunOptions, 'cache' | 'concurrency'>,
    private readonly started: number,
    private readonly priority: ReadonlyMap<string, number>,
    private readonly cache: Record<string, string>,
    private readonly repositoryFiles: readonly string[],
  ) {
    this.pending = new Map(planned.map((entry) => [entry.step.id, entry]))
    this.plannedIds = new Set(planned.map(({ step }) => step.id))
    this.exclusiveIds = new Set(planned.filter(({ step }) => step.exclusive === true).map(({ step }) => step.id))
  }

  async run() {
    while ((this.pending.size > 0 || this.active.size > 0) && !this.interrupted) {
      this.markBlocked()
      this.startReady()
      if (this.active.size === 0) break
      await Promise.race(this.active.values())
    }
    await Promise.allSettled(this.active.values())
  }

  private elapsed() {
    return performance.now() - this.started
  }

  private finish(id: string, report: ReportFields) {
    this.reports.set(id, { id, log: logPath(id), ...report })
  }

  /** The step's fingerprint when it is cacheable, and whether it can be skipped. */
  private async checkCache(step: CheckStep) {
    if (step.cache === undefined || !this.options.cache) return undefined
    const dependencyPrints = (step.dependsOn ?? []).map((id) => this.fingerprints.get(id) ?? '')
    const print = await stepFingerprint(step, this.repositoryFiles, dependencyPrints)
    this.fingerprints.set(step.id, print)
    const hit = this.cache[step.id] === print && (await stepOutputsExist(step))
    return { print, hit }
  }

  private async runStep({ step, commands, unchanged, missingScript }: PlannedStep) {
    const startMs = this.elapsed()
    const base = { startMs, commands: commands.map((command) => command.join(' ')) }
    if (missingScript !== undefined) {
      // A gate step with no script would pass while checking nothing, so it fails.
      const note = `package.json has no "${missingScript}" script`
      this.finish(step.id, { ...base, status: 'failed', durationMs: 0, exitCode: null, note })
      return
    }
    if (unchanged === true) {
      this.finish(step.id, { ...base, status: 'unchanged', durationMs: 0, exitCode: 0 })
      return
    }
    const cached = await this.checkCache(step)
    if (cached?.hit === true) {
      this.finish(step.id, { ...base, status: 'cached', durationMs: this.elapsed() - startMs, exitCode: 0 })
      return
    }
    const result = await runCommands(step, commands)
    if (result.interrupted) this.interrupted = true
    const status = result.exitCode === 0 ? 'passed' : 'failed'
    this.finish(step.id, { ...base, status, durationMs: this.elapsed() - startMs, exitCode: result.exitCode })
    if (status === 'passed' && cached !== undefined) this.cache[step.id] = cached.print
  }

  private isSatisfied(id: string) {
    if (!this.plannedIds.has(id)) return true
    const status = this.reports.get(id)?.status
    return status === 'passed' || status === 'cached' || status === 'unchanged'
  }

  private isFinished(id: string) {
    return !this.plannedIds.has(id) || this.reports.has(id)
  }

  /** A step whose dependency failed (or was blocked itself) is reported as blocked. */
  private markBlocked() {
    let changed = true
    while (changed) {
      changed = false
      for (const [id, entry] of this.pending) {
        const dependencies = entry.step.dependsOn ?? []
        if (!dependencies.every((dependency) => this.isFinished(dependency))) continue
        if (dependencies.every((dependency) => this.isSatisfied(dependency))) continue
        this.pending.delete(id)
        this.finish(id, { startMs: this.elapsed(), commands: [], status: 'blocked', durationMs: 0, exitCode: null })
        changed = true
      }
    }
  }

  private start(entry: PlannedStep) {
    this.pending.delete(entry.step.id)
    this.active.set(
      entry.step.id,
      this.runStep(entry).finally(() => this.active.delete(entry.step.id)),
    )
  }

  private startReady() {
    if ([...this.active.keys()].some((id) => this.exclusiveIds.has(id))) return
    const ready = [...this.pending.values()]
      .filter(({ step }) => (step.dependsOn ?? []).every((dependency) => this.isSatisfied(dependency)))
      .sort((left, right) => (this.priority.get(right.step.id) ?? 0) - (this.priority.get(left.step.id) ?? 0))
    const shared = ready.filter(({ step }) => step.exclusive !== true)
    for (const entry of shared) {
      if (this.active.size >= this.options.concurrency) return
      this.start(entry)
    }
    const exclusive = ready.find(({ step }) => step.exclusive === true)
    if (this.active.size === 0 && exclusive !== undefined) this.start(exclusive)
  }
}

export async function executeSteps(
  planned: readonly PlannedStep[],
  options: Pick<RunOptions, 'cache' | 'concurrency'>,
  started: number,
) {
  const priority = criticalPaths(planned, reportDurations(await readJsonFile(REPORT_FILE)))
  const cache = options.cache ? await readStepCache() : {}
  const usesCache = options.cache && planned.some(({ step }) => step.cache !== undefined)
  const repositoryFiles = usesCache ? await listRepositoryFiles() : []
  const graph = new StepGraphRun(planned, options, started, priority, cache, repositoryFiles)
  await graph.run()
  if (options.cache) await writeStepCache(cache)
  const execution: Execution = { reports: graph.reports, interrupted: graph.interrupted }
  return execution
}
