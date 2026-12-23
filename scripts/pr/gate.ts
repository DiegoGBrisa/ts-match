import { spawnSync } from 'node:child_process'
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { isMatching, P } from 'ts-match-stable'
import { parseJson, PR_SCRATCH_DIRECTORY } from './cli.js'
import { decode } from './decode.js'

/**
 * The `pr:ready` gate, in order. Each step runs the first script `package.json` defines. `check`
 * already runs the type, bundle and runtime budget gates; `bench:runtime:check` runs once more on its
 * own so its log, with the runtime ratios the blast radius reports, is the gate's. No test tier beyond
 * what `check` runs: the pre-push hook runs the affected unit tests, and CI runs every lane on the
 * pushed commit.
 */
export const GATE_STEPS: readonly (readonly string[])[] = [['check'], ['pack:check'], ['bench:runtime:check']]
/** The gate step whose log carries the runtime ratios the blast radius reports. */
export const RUNTIME_GATE_SCRIPTS: ReadonlySet<string> = new Set(['bench:runtime:check'])
const FAILURE_TAIL_LINES = 60
const MS_PER_SECOND = 1000
const GATE_LOG = /^gate-.*\.log$/
const isPackageJson = isMatching({ scripts: P.record(P.string, P.string) })

export interface GateRun {
  readonly logPath: string
  readonly seconds: number
  readonly passed: boolean
  readonly error?: Error
}

/** The scripts the gate runs given the defined ones, and the steps it skips for want of a script. */
export function gateScripts(defined: ReadonlySet<string>) {
  const scripts: string[] = []
  const skipped: string[] = []
  for (const step of GATE_STEPS) {
    const script = step.find((candidate) => defined.has(candidate))
    if (script === undefined) {
      skipped.push(step.join(' / '))
    } else {
      scripts.push(script)
    }
  }
  return { scripts, skipped }
}

export function gateCommands(scripts: readonly string[]) {
  return scripts.map((script) => `bun run ${script}`)
}

export function definedScripts(packageJsonText: string) {
  return new Set(Object.keys(decode(isPackageJson, parseJson(packageJsonText), 'package.json').scripts))
}

export function gateLogPath(script: string) {
  return path.join(PR_SCRATCH_DIRECTORY, `gate-${script.replaceAll(':', '-')}.log`)
}

function tail(filePath: string) {
  const lines = readFileSync(filePath, 'utf8').trimEnd().split('\n')
  return lines.slice(-FAILURE_TAIL_LINES).join('\n')
}

function runLogged(script: string) {
  const logPath = gateLogPath(script)
  const log = openSync(logPath, 'w')
  const startedAt = Date.now()
  const result = spawnSync('bun', ['run', script], { stdio: ['ignore', log, log] })
  closeSync(log)
  const seconds = Math.round((Date.now() - startedAt) / MS_PER_SECOND)
  const passed = result.error === undefined && result.status === 0
  const run: GateRun = { logPath, seconds, passed, ...(result.error === undefined ? {} : { error: result.error }) }
  return run
}

function removeOldGateLogs() {
  mkdirSync(PR_SCRATCH_DIRECTORY, { recursive: true })
  for (const name of readdirSync(PR_SCRATCH_DIRECTORY)) {
    if (GATE_LOG.test(name)) rmSync(path.join(PR_SCRATCH_DIRECTORY, name))
  }
}

/**
 * Runs each script through `run` and stops at the first that fails. A green script prints one line;
 * a red one prints its error or the end of its log.
 */
export function runGateScripts(scripts: readonly string[], run: (script: string) => GateRun) {
  for (const script of scripts) {
    const result = run(script)
    if (!result.passed) {
      console.error(`gate: bun run ${script} failed after ${String(result.seconds)}s (log: ${result.logPath})`)
      console.error(result.error?.message ?? tail(result.logPath))
      return false
    }
    console.log(`gate: bun run ${script} ok (${String(result.seconds)}s)`)
  }
  return true
}

/** The `pr:ready` gate, each script logged to `.tmp/pr/gate-<script>.log`. */
export function runReadyGate() {
  removeOldGateLogs()
  const { scripts, skipped } = gateScripts(definedScripts(readFileSync('package.json', 'utf8')))
  if (skipped.length > 0) {
    // A gate with a missing script would pass while checking nothing.
    for (const step of skipped) console.error(`gate: package.json has no ${step} script`)
    return { commands: gateCommands(scripts), passed: false, runtimeLogPath: undefined }
  }
  const runtimeScript = scripts.find((script) => RUNTIME_GATE_SCRIPTS.has(script))
  return {
    commands: gateCommands(scripts),
    passed: runGateScripts(scripts, runLogged),
    runtimeLogPath: runtimeScript === undefined ? undefined : gateLogPath(runtimeScript),
  }
}
