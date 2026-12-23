/**
 * The no-cheating check (`bun run check:no-cheating`): fails when the working tree checks less than
 * the merge base with origin/main. New suppressions and silencing casts, removed negative type
 * assertions, a weaker tsconfig, a loosened lint config, a raised budget or grown only-shrinks
 * list, skipped or deleted tests, and hand-edited generated files. Each finding names its kind.
 *
 *   bun scripts/no-cheating/run.ts [--base <ref>]
 *
 * Prints one `file:line [no-cheating/<kind>] message` line per finding and nothing when clean. In
 * CI a missing origin/main is an error, so the check cannot pass by comparing with HEAD.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { P, isMatching } from 'ts-match-stable'
import { environmentVariable } from '../script-utils.js'
import { parseBaseArgument, repositoryRoot, resolveBase } from './base.js'
import { type Finding, formatFinding } from './findings.js'
import { bunGenerator, type GeneratorRun, generatedFileFindings } from './generated-files.js'
import { changedSince, listing, movedSince, textsAt } from './git-files.js'
import { lintConfigFindings } from './lint-config.js'
import { negativeAssertionFindings } from './negative-assertions.js'
import { ratchetFindings } from './ratchets.js'
import { deletedTestFindings, skippedTestFindings } from './skipped-tests.js'
import { newSuppressions } from './suppressions.js'
import { tsconfigFindings } from './tsconfig.js'

const MAX_TEXT_BYTES = 4 * 1024 * 1024
const SCRIPT_ARGUMENTS_START = 2

async function currentText(root: string, file: string) {
  try {
    const text = await readFile(path.join(root, file), 'utf8')
    return text.length > MAX_TEXT_BYTES ? undefined : text
  } catch {
    return undefined
  }
}

async function packageScripts(root: string) {
  const manifest: unknown = JSON.parse((await currentText(root, 'package.json')) ?? '{}')
  return new Set(isMatching({ scripts: P.record(P.string, P.string) }, manifest) ? Object.keys(manifest.scripts) : [])
}

interface FileState {
  readonly file: string
  readonly before: string | undefined
  readonly after: string | undefined
}

function perFileFindings(state: FileState) {
  return [
    ...(state.after === undefined ? [] : newSuppressions(state.file, state.before, state.after)),
    ...lintConfigFindings(state.file, state.before, state.after),
    ...ratchetFindings(state.file, state.before, state.after),
    ...skippedTestFindings(state.file, state.before, state.after),
  ]
}

/** Every finding between `base` and the working tree of the repository at `root`. */
export async function noCheatingFindings(root: string, base: string, generator?: GeneratorRun) {
  const files = await changedSince(root, base)
  if (files.length === 0) return [] satisfies Finding[]
  const [before, afterTexts, listed, moved] = await Promise.all([
    textsAt(root, base, files),
    Promise.all(files.map((file) => currentText(root, file))),
    listing(root),
    movedSince(root, base),
  ])
  const states: FileState[] = files.map((file, index) => ({ file, before: before.get(file), after: afterTexts[index] }))
  const present = new Set(listed)
  const [deleted, tsconfig] = await Promise.all([
    deletedTestFindings({
      changes: states.map((state) => ({
        file: state.file,
        existedBefore: state.before !== undefined,
        existsNow: present.has(state.file),
      })),
      moved,
      exists: (file) => Promise.resolve(present.has(file)),
      existed: async (file) => (await textsAt(root, base, [file])).get(file) !== undefined,
      textNow: (file) => currentText(root, file),
    }),
    tsconfigFindings({
      root,
      changed: files,
      files: listed,
      before: (file) => Promise.resolve(before.get(file)),
    }),
  ])
  return [
    ...states.flatMap(perFileFindings),
    ...negativeAssertionFindings(states),
    ...deleted,
    ...tsconfig,
    ...generatedFileFindings(files, generator ?? bunGenerator(root, await packageScripts(root))),
  ] satisfies Finding[]
}

export async function main(argv: readonly string[]) {
  const root = await repositoryRoot()
  const requested = parseBaseArgument(argv)
  const { base, fallback } = await resolveBase(root, requested)
  if (fallback && environmentVariable('CI') !== undefined) {
    console.log('no-cheating: origin/main is missing; fetch it (actions/checkout fetch-depth: 0)')
    return 1
  }
  if (fallback) console.warn('no-cheating: no origin/main; comparing with HEAD, so uncommitted changes only')
  const findings = await noCheatingFindings(root, base)
  for (const finding of findings) console.log(formatFinding(finding))
  return findings.length > 0 ? 1 : 0
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(SCRIPT_ARGUMENTS_START))
}
