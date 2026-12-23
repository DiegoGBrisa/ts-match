/**
 * Generated files edited by hand (`generated-file`): the committed benchmark results and the README
 * comparison tables between their markers come from `bun run docs:benchmarks` (ADR 0004). When one
 * of them changed and the generator exists, `bun run docs:benchmarks --check` must pass; it writes
 * nothing and exits 1 when anything is stale.
 */
import { spawnSync } from 'node:child_process'
import type { Finding } from './findings.js'

export const GENERATOR_SCRIPT = 'docs:benchmarks'
const GENERATED = /^(?:README\.md|benchmarks\/results\/[\w-]+\.json)$/u
const OUTPUT_LIMIT_BYTES = 16 * 1024 * 1024

export interface GeneratorRun {
  /** Whether package.json has the generator script. */
  readonly available: boolean
  /** Runs the generator's check; true when everything generated is current. */
  readonly current: () => boolean
}

export function bunGenerator(root: string, scripts: ReadonlySet<string>) {
  const run: GeneratorRun = {
    available: scripts.has(GENERATOR_SCRIPT),
    current: () =>
      spawnSync('bun', ['run', GENERATOR_SCRIPT, '--check'], {
        cwd: root,
        stdio: 'ignore',
        maxBuffer: OUTPUT_LIMIT_BYTES,
      }).status === 0,
  }
  return run
}

/** A finding on the first changed generated file when the generator says it is stale. */
export function generatedFileFindings(changed: readonly string[], generator: GeneratorRun) {
  const file = changed.find((candidate) => GENERATED.test(candidate))
  if (file === undefined || !generator.available || generator.current()) return []
  const finding: Finding = {
    file,
    id: 'generated-file',
    message: `differs from what \`bun run ${GENERATOR_SCRIPT}\` writes; run it instead of editing the output`,
  }
  return [finding]
}
