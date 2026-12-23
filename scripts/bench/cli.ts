import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'

const MAX_COMMAND_OUTPUT_BYTES = 256 * 1024 * 1024

/** Absolute path of the repository root. */
export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Result of a finished child process with stdout and stderr joined. */
export interface CommandResult {
  readonly status: number
  readonly output: string
}

/**
 * Runs a command without a shell and captures its output.
 *
 * @param command - Executable to run.
 * @param args - Arguments, one token per item.
 * @param cwd - Working directory, defaults to the repository root.
 * @returns Exit status (1 when the process was killed) and joined output.
 */
export function runCapture(command: string, args: readonly string[], cwd = REPO_ROOT): CommandResult {
  const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', maxBuffer: MAX_COMMAND_OUTPUT_BYTES })
  if (result.error !== undefined) throw result.error
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` }
}

/** Returns `true` when the flag (for example `--check`) is present. */
export function hasFlag(args: readonly string[], flag: string): boolean {
  return args.includes(flag)
}

/** Returns the value after `flag` (`--tsc path`), or `undefined` when absent. */
export function flagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag)
  if (index === -1) return undefined
  const value = args[index + 1]
  if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value`)
  return value
}

/**
 * Reads and parses a JSON file from the repository.
 *
 * Callers validate the result with `assertMatching` and a concrete pattern.
 *
 * @param relativePath - Path from the repository root.
 * @returns The parsed JSON, not yet validated.
 */
export function readJsonFile(relativePath: string): unknown {
  return JSON.parse(readFileSync(join(REPO_ROOT, relativePath), 'utf8'))
}

/**
 * Formats text with the repository Prettier config, so generated files pass `format:check`.
 *
 * @param relativePath - Path from the repository root; selects the parser and config.
 * @param text - Unformatted text.
 */
export async function formatForRepository(relativePath: string, text: string): Promise<string> {
  const filepath = join(REPO_ROOT, relativePath)
  const config = await resolveConfig(filepath)
  return format(text, { ...config, filepath })
}

/** Writes a file relative to the repository root. */
export function writeRepositoryFile(relativePath: string, text: string): void {
  writeFileSync(join(REPO_ROOT, relativePath), text)
}

/** Reads a file relative to the repository root, or `undefined` when it does not exist. */
export function readRepositoryFile(relativePath: string): string | undefined {
  try {
    return readFileSync(join(REPO_ROOT, relativePath), 'utf8')
  } catch {
    return undefined
  }
}

/** Ends the process with a failure message when `failures` is not empty. */
export function exitWithFailures(title: string, failures: readonly string[], fixHint: string): void {
  if (failures.length === 0) return
  console.error(`\n${title}`)
  for (const failure of failures) console.error(`  - ${failure}`)
  console.error(`\n${fixHint}`)
  process.exitCode = 1
}
