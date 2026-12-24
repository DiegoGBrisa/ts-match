import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { REPO_ROOT } from './cli.js'

/** Library a bundle entry imports. */
export type BundleLibrary = 'ts-match' | 'ts-pattern'

/** One bundle to build and measure. */
export interface BundleEntry {
  /** Stable id used in budgets and results, for example `{ match, P }` or `subpath ./match`. */
  readonly id: string
  readonly library: BundleLibrary
  /** Entry module source; imports use absolute paths. */
  readonly source: string
  readonly format: 'esm' | 'cjs'
  /** Runtime entries must never pull in the `/eslint` or CLI modules. */
  readonly runtime: boolean
  /** Entries that must bundle to exactly 0 bytes. */
  readonly empty: boolean
}

/** Runtime subpaths from `package.json#exports`, plus `./eslint` (tooling, measured but not runtime). */
const RUNTIME_SUBPATHS = ['.', './match', './match-by', './patterns', './assertions', './errors', './group'] as const
const TOOLING_SUBPATHS = ['./eslint'] as const

/** Named combinations people import together. */
const COMBINATIONS: readonly (readonly string[])[] = [
  ['match', 'P'],
  ['matchBy', 'P'],
  ['match', 'matchBy', 'P'],
  ['isMatching', 'P'],
  ['assertMatching', 'P'],
  ['match', 'matchBy', 'P', 'isMatching', 'assertMatching'],
]

const TS_PATTERN_NAMED: readonly (readonly string[])[] = [['match'], ['isMatching'], ['P'], ['match', 'P']]

const ESM_ROOT = join(REPO_ROOT, 'dist/index.js')
const CJS_ROOT = join(REPO_ROOT, 'dist-cjs/index.js')

function distPath(subpath: string) {
  return subpath === '.' ? ESM_ROOT : join(REPO_ROOT, 'dist', subpath.replace(/^\.\//, ''), 'index.js')
}

/** Display id for named imports, for example `{ match, P }`. */
export function namedId(names: readonly string[]): string {
  return `{ ${names.join(', ')} }`
}

function named(library: BundleLibrary, names: readonly string[], modulePath: string): BundleEntry {
  return {
    id: namedId(names),
    library,
    source: `export { ${names.join(', ')} } from ${JSON.stringify(modulePath)}\n`,
    format: 'esm',
    runtime: true,
    empty: false,
  }
}

function everything(library: BundleLibrary, modulePath: string): BundleEntry {
  const source = `export * from ${JSON.stringify(modulePath)}\n`
  return { id: 'everything', library, source, format: 'esm', runtime: true, empty: false }
}

function subpath(path: string, runtime: boolean): BundleEntry {
  const source = `export * from ${JSON.stringify(distPath(path))}\n`
  return { id: `subpath ${path}`, library: 'ts-match', source, format: 'esm', runtime, empty: false }
}

/**
 * Lists every bundle entry: each value export alone, each subpath, common
 * combinations, everything, the side-effect check, the CommonJS `require`, and
 * ts-pattern comparison rows.
 *
 * @param tsPatternPath - Resolved ESM entry of ts-pattern.
 */
export async function bundleEntries(tsPatternPath: string): Promise<readonly BundleEntry[]> {
  const rootModule: unknown = await import(pathToFileURL(ESM_ROOT).href)
  if (typeof rootModule !== 'object' || rootModule === null) throw new Error('dist/index.js has no exports')
  const exportNames = Object.keys(rootModule).sort()
  return [
    {
      id: 'import {}',
      library: 'ts-match',
      source: `import {} from ${JSON.stringify(ESM_ROOT)}\n`,
      format: 'esm',
      runtime: true,
      empty: true,
    },
    ...exportNames.map((name) => named('ts-match', [name], ESM_ROOT)),
    ...COMBINATIONS.map((names) => named('ts-match', names, ESM_ROOT)),
    everything('ts-match', ESM_ROOT),
    ...RUNTIME_SUBPATHS.filter((path) => path !== '.').map((path) => subpath(path, true)),
    ...TOOLING_SUBPATHS.map((path) => subpath(path, false)),
    {
      id: 'require()',
      library: 'ts-match',
      source: `module.exports = require(${JSON.stringify(CJS_ROOT)})\n`,
      format: 'cjs',
      runtime: true,
      empty: false,
    },
    ...TS_PATTERN_NAMED.map((names) => named('ts-pattern', names, tsPatternPath)),
    everything('ts-pattern', tsPatternPath),
  ]
}

/** `true` when a bundled input path belongs to the `/eslint` or CLI modules. */
export function isToolingInput(inputPath: string): boolean {
  return /(^|\/)dist(-cjs)?\/(eslint|cli)\//.test(inputPath.replaceAll('\\', '/'))
}
