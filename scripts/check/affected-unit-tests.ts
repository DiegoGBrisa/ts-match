/**
 * The tests `bun run verify` runs before a push: only those affected by the files changed since
 * the merge base with origin/main (committed, staged, unstaged or untracked), found through
 * Vitest's module graph (`vitest related`). Vitest runs on Bun locally and on Node in CI.
 *
 *   bun scripts/check/affected-unit-tests.ts [--base <ref>] [--editor-dx]
 *
 * - No merge base with the base (no origin/main, say): every test, never nothing.
 * - No changed file: nothing runs, and the step passes.
 * - A change to `bun.lock`, `package.json`, a Vitest config or a tsconfig: every test but the
 *   editor-DX ones (see below), since the module graph stops at node_modules and configs change
 *   how every test runs.
 * - The editor-DX tests never run here: they time out next to lint and typecheck. `--editor-dx`
 *   (the exclusive `editor-dx-affected` step) runs all of them alone when TypeScript under `src/`
 *   or a whole-tier file changed, since their language service reads the source from disk and the
 *   module graph does not see it.
 * - A change to any file that is not TypeScript under `src/` or `tests/` adds the tests that read
 *   repository files from disk: the scripts' tests and the CLI tests (which read skills/).
 *
 * What this misses, and `bun run check` and CI catch: another test that reads a file from disk
 * instead of importing it, a module loaded through a computed import specifier, and a test that
 * fails only next to files this run leaves out.
 */
import { spawnSync } from 'node:child_process'
import { DEFAULT_BASE } from './arguments.js'
import { matchesAny } from './glob.js'
import { listChangedFiles, listRepositoryFiles } from './repository-files.js'
import { vitest } from './step-helpers.js'

/** Changes the module graph cannot follow into a test, so they run every test. */
const WHOLE_TIER_FILES = ['bun.lock', 'package.json', 'vitest*.config.ts', 'tsconfig*.json']
/** Files whose dependents the module graph finds: TypeScript the tests import. */
const IMPORTED_SOURCE_FILES = ['{src,tests}/**/*.ts']
/** Source whose types the editor-DX tests read through a language service. */
const LANGUAGE_SERVICE_SOURCES = ['src/**/*.ts']
/**
 * The editor-DX tests time out next to lint and typecheck, so `test-affected` leaves them out and
 * the exclusive `editor-dx-affected` step runs them alone (`--editor-dx`).
 */
const EDITOR_DX_EXCLUDE = '**/*editor-dx.test.ts'
/** Tests that read repository files from disk. */
const DISK_READING_TESTS = ['scripts/**/__tests__/**/*.test.ts', 'src/cli/__tests__/*.test.ts']
/** Above this many files, every test runs: about the same cost, and a shorter command line. */
const MAX_RELATED_FILES = 300
const SCRIPT_ARGUMENTS_START = 2

export type UnitTestSelection =
  | { readonly kind: 'whole-tier'; readonly reason: string }
  | { readonly kind: 'none' }
  /** Run the tests that depend on these files, and these files when they are tests. */
  | { readonly kind: 'related'; readonly files: readonly string[] }

function addedTests(changedFiles: readonly string[], repositoryFiles: readonly string[]) {
  const diskReading = changedFiles.some((file) => !matchesAny(file, IMPORTED_SOURCE_FILES))
  return diskReading ? repositoryFiles.filter((file) => matchesAny(file, DISK_READING_TESTS)) : []
}

/**
 * The editor-DX run for the changed files: every editor-DX test when a source file or a
 * whole-tier file changed (or there is no merge base), otherwise nothing.
 */
export function editorDxCommand(changedFiles: readonly string[] | undefined) {
  const affected =
    changedFiles === undefined ||
    changedFiles.some((file) => matchesAny(file, [...LANGUAGE_SERVICE_SOURCES, ...WHOLE_TIER_FILES]))
  return affected ? vitest('run', 'editor-dx.test.ts') : undefined
}

/**
 * Which tests to run for the changed files (repository paths, deletions included), or every test
 * when `changedFiles` is undefined (no merge base). `repositoryFiles` lists the files that exist.
 */
export function selectUnitTests(changedFiles: readonly string[] | undefined, repositoryFiles: readonly string[]) {
  if (changedFiles === undefined) {
    return { kind: 'whole-tier', reason: 'no merge base to compare with' } satisfies UnitTestSelection
  }
  if (changedFiles.length === 0) return { kind: 'none' } satisfies UnitTestSelection
  const wholeTier = changedFiles.find((file) => matchesAny(file, WHOLE_TIER_FILES))
  if (wholeTier !== undefined) return { kind: 'whole-tier', reason: `${wholeTier} changed` } satisfies UnitTestSelection
  const files = [...new Set([...changedFiles, ...addedTests(changedFiles, repositoryFiles)])]
  if (files.length > MAX_RELATED_FILES) {
    return { kind: 'whole-tier', reason: `${files.length} files to relate` } satisfies UnitTestSelection
  }
  return { kind: 'related', files } satisfies UnitTestSelection
}

/** One line for the step's log: what runs and why. */
export function describeSelection(selection: UnitTestSelection, changedCount: number) {
  if (selection.kind === 'whole-tier') return `tests: every test (${selection.reason})`
  if (selection.kind === 'none') return 'tests: no file changed since the merge base'
  return `tests: those affected by ${changedCount} changed files`
}

/** The Vitest command for a selection, or undefined when nothing runs. */
export function vitestCommand(selection: UnitTestSelection) {
  if (selection.kind === 'none') return undefined
  if (selection.kind === 'whole-tier') return vitest('run', '--exclude', EDITOR_DX_EXCLUDE)
  return vitest('related', '--run', '--passWithNoTests', '--exclude', EDITOR_DX_EXCLUDE, ...selection.files)
}

function baseArgument(argv: readonly string[]) {
  const index = argv.indexOf('--base')
  return index === -1 ? DEFAULT_BASE : (argv[index + 1] ?? DEFAULT_BASE)
}

async function changedSince(base: string) {
  try {
    return await listChangedFiles(base, process.cwd(), { includeDeleted: true })
  } catch {
    return undefined
  }
}

function editorDxRun(changed: readonly string[] | undefined) {
  const command = editorDxCommand(changed)
  console.log(command === undefined ? 'editor-dx: no source file changed' : 'editor-dx: every editor-DX test')
  return command
}

async function affectedRun(changed: readonly string[] | undefined) {
  const selection = selectUnitTests(changed, await listRepositoryFiles())
  console.log(describeSelection(selection, changed?.length ?? 0))
  return vitestCommand(selection)
}

async function main(argv: readonly string[]) {
  const changed = await changedSince(baseArgument(argv))
  const command = argv.includes('--editor-dx') ? editorDxRun(changed) : await affectedRun(changed)
  if (command === undefined) return 0
  const [executable, ...args] = command
  return spawnSync(executable, args, { stdio: 'inherit' }).status ?? 1
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(SCRIPT_ARGUMENTS_START))
}
