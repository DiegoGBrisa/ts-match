/**
 * Command helpers for the step graph in ./steps.ts. Tools run on the runtime their package
 * scripts use: repository scripts and ESLint on Bun, tsc and Prettier on Node. Vitest runs on Bun
 * locally (faster) and on Node in CI, where the tests must prove V8 behaviour (ADR 0003); coverage
 * always runs on Node, since the V8 coverage provider needs V8.
 */
import { environmentVariable } from '../script-utils.js'
import type { StepCommand } from './step-model.js'

const BUN = process.execPath.includes('bun') ? process.execPath : 'bun'
const NODE = 'node'
const TSC = 'node_modules/typescript/bin/tsc'
const VITEST = 'node_modules/vitest/vitest.mjs'
const PRETTIER = 'node_modules/prettier/bin/prettier.cjs'
const ESLINT = 'node_modules/eslint/bin/eslint.js'

/** True in CI (GitHub Actions sets `CI=true`). */
export function inCi(read = environmentVariable) {
  const value = read('CI')
  return value !== undefined && value !== '' && value !== 'false'
}

export function bunScript(script: string, ...args: string[]) {
  return [BUN, script, ...args] satisfies StepCommand
}

/** `bun run <script>`, for steps that run a package.json script another tool owns. */
export function packageScript(script: string, ...args: string[]) {
  return [BUN, 'run', script, ...args] satisfies StepCommand
}

export function tsc(project: string) {
  return [NODE, TSC, '-p', project, '--noEmit', '--pretty', 'false'] satisfies StepCommand
}

export function tscEmit(project: string) {
  return [NODE, TSC, '-p', project, '--pretty', 'false'] satisfies StepCommand
}

/** Vitest on Bun locally and on Node in CI. */
export function vitest(...args: string[]) {
  return inCi()
    ? ([NODE, VITEST, ...args] satisfies StepCommand)
    : ([BUN, '--bun', VITEST, ...args] satisfies StepCommand)
}

/** Vitest on Node, for V8 coverage. */
export function nodeVitest(...args: string[]) {
  return [NODE, VITEST, ...args] satisfies StepCommand
}

/** Vitest on Bun, for tests of scripts that use Bun APIs. */
export function bunVitest(...args: string[]) {
  return [BUN, '--bun', VITEST, ...args] satisfies StepCommand
}

export function prettier(...args: string[]) {
  return [NODE, PRETTIER, ...args] satisfies StepCommand
}

/**
 * ESLint on Bun (it imports the local rules as TypeScript), one `file:line:col` line per problem.
 * `--concurrency auto` lints on worker threads: type-aware lint is the longest static step, and on
 * a loaded 14-core machine it ran in 60s against 113s single-threaded, with the same findings.
 */
export function eslint(...args: string[]) {
  return [
    BUN,
    '--bun',
    ESLINT,
    '--concurrency',
    'auto',
    '--format',
    './scripts/check/eslint-formatter.ts',
    ...args,
  ] satisfies StepCommand
}

export const TYPESCRIPT_INPUTS = ['**/*.ts', 'tsconfig*.json', 'package.json', 'bun.lock']
export const LINT_CONFIG = ['eslint.config.mjs', 'eslint-rules/**', 'tsconfig*.json', 'package.json', 'bun.lock']
export const FORMAT_CONFIG = ['.prettierrc.json', '.prettierignore', 'package.json', 'bun.lock']
export const STANDARDS_IMPLEMENTATION = ['scripts/standards/**', 'scripts/skills-lock/**']
