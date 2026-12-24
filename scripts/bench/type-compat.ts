import { join } from 'node:path'
import { flagValue, REPO_ROOT, runCapture } from './cli.js'
import { CLI_ARGUMENT_OFFSET } from '../script-utils.js'

/**
 * Lowest TypeScript version that passes `test:type:compat`. Every 5.x release
 * from 5.4.5 to 5.9.3 fails `test:type` (handler return literals widen), so the
 * floor is the first stable 6.0. Raise it when it stops passing; never lower it
 * without running the lane.
 */
export const TYPESCRIPT_FLOOR = '6.0.2'

/** A TypeScript version under test and how to reach its `tsc`. */
interface CompatLane {
  readonly name: string
  readonly resolveTsc: () => string
}

const OUTPUT_TAIL_CHARS = 4000

/** Installs (cached) `typescript@version` with bunx and returns its `tsc` path. */
function bunxTsc(version: string) {
  const { status, output } = runCapture('bunx', ['-p', `typescript@${version}`, 'sh', '-c', 'command -v tsc'])
  const path = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.endsWith('/tsc'))
    .at(-1)
  if (status !== 0 || path === undefined || path === '')
    throw new Error(`cannot install typescript@${version}: ${output}`)
  return path
}

const LANES: Readonly<Record<string, CompatLane>> = {
  floor: { name: `floor (${TYPESCRIPT_FLOOR})`, resolveTsc: () => bunxTsc(TYPESCRIPT_FLOOR) },
  '6': { name: 'TypeScript 6', resolveTsc: () => join(REPO_ROOT, 'node_modules/typescript/bin/tsc') },
  '7': { name: 'TypeScript 7', resolveTsc: () => join(REPO_ROOT, 'node_modules/typescript-7/bin/tsc') },
}

/** One check of a lane: a label and the command that must exit 0. */
function laneSteps(tscPath: string): readonly (readonly [string, string, readonly string[]])[] {
  return [
    ['test:type', 'node', [tscPath, '-p', 'tsconfig.type-tests.json', '--noEmit']],
    ['test:diagnostics', 'bun', ['scripts/check-diagnostics.ts', '--tsc', tscPath]],
    ['type scenarios', 'bun', ['scripts/bench/types.ts', '--tsc', tscPath, '--ts-match-only']],
  ]
}

function runLane(lane: CompatLane): readonly string[] {
  const tscPath = lane.resolveTsc()
  const version = runCapture('node', [tscPath, '--version']).output.trim()
  console.log(`\n${lane.name}: ${version}`)
  const failures: string[] = []
  for (const [label, command, args] of laneSteps(tscPath)) {
    const { status, output } = runCapture(command, args)
    console.log(`  ${status === 0 ? 'ok  ' : 'FAIL'} ${label}`)
    if (status !== 0) {
      failures.push(`${lane.name} ${label}`)
      console.log(output.slice(-OUTPUT_TAIL_CHARS))
    }
  }
  return failures
}

const args = process.argv.slice(CLI_ARGUMENT_OFFSET)
const explicitVersion = flagValue(args, '--ts')
const laneFlag = flagValue(args, '--lane')
const lanes: readonly CompatLane[] =
  explicitVersion === undefined
    ? Object.entries(LANES)
        .filter(([key]) => laneFlag === undefined || key === laneFlag)
        .map(([, lane]) => lane)
    : [{ name: `TypeScript ${explicitVersion}`, resolveTsc: () => bunxTsc(explicitVersion) }]
if (lanes.length === 0) throw new Error(`unknown --lane ${String(laneFlag)}; use floor, 6 or 7`)

const failures = lanes.flatMap(runLane)
if (failures.length > 0) {
  console.error(`\nTypeScript compatibility failed: ${failures.join(', ')}`)
  console.error(
    `Fix the types for that version, or raise TYPESCRIPT_FLOOR in scripts/bench/type-compat.ts and the README.`,
  )
  process.exitCode = 1
} else {
  console.log(`\nTypeScript compatibility ok (${lanes.map((lane) => lane.name).join(', ')})`)
}
