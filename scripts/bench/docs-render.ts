/** Instantiation and type counts of one scenario on one compiler major. */
export interface TypeCounts {
  readonly instantiations: number
  readonly types: number
  /** Error code the scenario hits by design or as a tracked known failure. */
  readonly error?: string
}

/** One row of `benchmarks/results/types.json`. */
export interface TypeResultRow {
  readonly name: string
  readonly title: string
  readonly 'ts-match': Readonly<Record<string, TypeCounts>>
  readonly 'ts-pattern'?: Readonly<Record<string, TypeCounts>>
}

/** `benchmarks/results/types.json`: deterministic counts only (no memory or time). */
export interface TypeResults {
  readonly compilers: Readonly<Record<string, string>>
  readonly scenarios: readonly TypeResultRow[]
}

/** One row of `benchmarks/results/bundle.json`. */
export interface BundleResultRow {
  readonly name: string
  readonly library: string
  readonly entry: string
  readonly minified: number
  readonly gzip: number
  readonly brotli: number
}

/** `benchmarks/results/bundle.json`. */
export interface BundleResults {
  readonly bundler: string
  readonly bundles: readonly BundleResultRow[]
}

/** Bundle rows shown in the README, in order. */
export const README_BUNDLE_ENTRIES: readonly string[] = [
  '{ match }',
  '{ matchBy }',
  '{ P }',
  '{ isMatching }',
  '{ assertMatching }',
  '{ match, P }',
  '{ match, matchBy, P }',
  'everything',
  'require()',
]

const BYTES_PER_KB = 1000
const KB_DECIMALS = 1
const NO_EQUIVALENT = '—'

const integer = (value: number) => value.toLocaleString('en-US')
const kilobytes = (bytes: number) => `${(bytes / BYTES_PER_KB).toFixed(KB_DECIMALS)} kB`

function countCell(counts: TypeCounts | undefined) {
  if (counts === undefined) return NO_EQUIVALENT
  return counts.error === undefined
    ? integer(counts.instantiations)
    : `${integer(counts.instantiations)} (${counts.error})`
}

function table(header: readonly string[], rows: readonly (readonly string[])[]) {
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n')
}

/**
 * Renders the type-cost comparison table for the README.
 *
 * @param results - Committed type results.
 */
export function renderTypesSection(results: TypeResults): string {
  const majors = Object.keys(results.compilers).sort().reverse()
  const header = ['Scenario', ...majors.flatMap((major) => [`ts-match TS ${major}`, `ts-pattern TS ${major}`])]
  const rows = results.scenarios.map((row) => [
    row.title,
    ...majors.flatMap((major) => [countCell(row['ts-match'][major]), countCell(row['ts-pattern']?.[major])]),
  ])
  const versions = majors.map((major) => results.compilers[major]).join(' and ')
  return [
    '#### Type-check cost',
    '',
    `Type instantiations per consumer scenario (\`benchmarks/types/\`), compiled one at a time against the built declarations with TypeScript ${versions}, \`skipLibCheck\` off. Lower is better. ${NO_EQUIVALENT} means ts-pattern has no equivalent API; an error code marks a scenario that fails to compile by design or as a tracked known failure.`,
    '',
    table(header, rows),
  ].join('\n')
}

/**
 * Renders the bundle-size comparison table for the README.
 *
 * @param results - Committed bundle results.
 */
export function renderBundleSection(results: BundleResults): string {
  const find = (library: string, entry: string) =>
    results.bundles.find((row) => row.library === library && row.entry === entry)
  const rows = README_BUNDLE_ENTRIES.flatMap((entry) => {
    const own = find('ts-match', entry)
    if (own === undefined) return []
    const other = find('ts-pattern', entry)
    return [
      [
        entry === 'everything' ? 'Everything (`export *`)' : `\`${entry}\``,
        kilobytes(own.minified),
        kilobytes(own.gzip),
        kilobytes(own.brotli),
        other === undefined ? NO_EQUIVALENT : kilobytes(other.gzip),
      ],
    ]
  })
  return [
    '#### Bundle size',
    '',
    `Minified and tree-shaken with ${results.bundler} (ESM; \`require()\` is the whole CommonJS entry). \`import {}\` bundles to 0 bytes.`,
    '',
    table(['Import', 'ts-match minified', 'ts-match gzip', 'ts-match brotli', 'ts-pattern gzip'], rows),
  ].join('\n')
}

/**
 * Replaces the text between `<!-- benchmarks:<name>:start -->` and `<!-- benchmarks:<name>:end -->`.
 *
 * @param text - Whole document.
 * @param name - Marker name, for example `types`.
 * @param content - New content placed between the markers.
 * @throws When the markers are missing, duplicated or out of order.
 */
export function replaceBetweenMarkers(text: string, name: string, content: string): string {
  const start = `<!-- benchmarks:${name}:start -->`
  const end = `<!-- benchmarks:${name}:end -->`
  const startIndex = text.indexOf(start)
  const endIndex = text.indexOf(end)
  const duplicated = text.indexOf(start, startIndex + 1) !== -1 || text.indexOf(end, endIndex + 1) !== -1
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex || duplicated) {
    throw new Error(`expected exactly one "${start}" followed by one "${end}"`)
  }
  return `${text.slice(0, startIndex + start.length)}\n\n${content}\n\n${text.slice(endIndex)}`
}
