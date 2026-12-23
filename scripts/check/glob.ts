/**
 * Glob matching through `Bun.Glob`, which matches dot files with `*` and `**` (Node's
 * `path.matchesGlob` does not). The repository scripts run on Bun (ADR 0003), and so do their
 * tests (`bun --bun vitest`); the Bun API is read structurally, so no Bun type package is needed.
 */
interface BunGlob {
  match(path: string): boolean
}

interface BunGlobApi {
  readonly Glob: new (pattern: string) => BunGlob
}

function isBunGlobApi(value: unknown): value is BunGlobApi {
  return typeof value === 'object' && value !== null && 'Glob' in value && typeof value.Glob === 'function'
}

const compiled = new Map<string, BunGlob>()

function bunGlob(pattern: string) {
  const known = compiled.get(pattern)
  if (known !== undefined) return known
  const bun: unknown = Reflect.get(globalThis, 'Bun')
  if (!isBunGlobApi(bun)) throw new Error('glob matching needs the Bun runtime: run with `bun` or `bun --bun vitest`')
  const glob = new bun.Glob(pattern)
  compiled.set(pattern, glob)
  return glob
}

/** Whether a repository path (with `/` separators) matches any of the globs. */
export function matchesAny(file: string, globs: readonly string[]) {
  return globs.some((pattern) => bunGlob(pattern).match(file))
}
