import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { bunBuild } from './bun-build.js'
import { bundleEntries, isToolingInput, type BundleEntry, type BundleLibrary } from './bundle-entries.js'

const GZIP_LEVEL = 9

/** Byte sizes of one bundle. */
export interface BundleSizes {
  readonly minified: number
  readonly gzip: number
  readonly brotli: number
}

/** One measured bundle. */
export interface BundleMeasurement {
  readonly id: string
  readonly library: BundleLibrary
  readonly sizes: BundleSizes
  /** Entry rule violations (tooling modules in a runtime bundle, non-empty side-effect check). */
  readonly problems: readonly string[]
}

/**
 * Measures minified, gzip (level 9) and brotli (quality 11) sizes.
 * Empty output counts as 0 bytes for every column.
 */
export function measureText(text: string): BundleSizes {
  const bytes = Buffer.from(text)
  if (bytes.length === 0) return { minified: 0, gzip: 0, brotli: 0 }
  return {
    minified: bytes.length,
    gzip: gzipSync(bytes, { level: GZIP_LEVEL }).length,
    brotli: brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY },
    }).length,
  }
}

function entryProblems(entry: BundleEntry, sizes: BundleSizes, inputs: readonly string[]): readonly string[] {
  const problems: string[] = []
  if (entry.empty && sizes.minified !== 0) {
    problems.push(`must bundle to 0 bytes (side-effect free), got ${sizes.minified}`)
  }
  const tooling = entry.runtime ? inputs.filter(isToolingInput) : []
  if (tooling.length > 0) problems.push(`runtime bundle reaches tooling modules: ${tooling.join(', ')}`)
  return problems
}

async function measureEntry(entry: BundleEntry, directory: string, index: number): Promise<BundleMeasurement> {
  const entryPath = join(directory, `entry-${index}.${entry.format === 'cjs' ? 'cjs' : 'mjs'}`)
  writeFileSync(entryPath, entry.source)
  const { text, inputs } = await bunBuild({
    entrypoints: [entryPath],
    format: entry.format,
    target: entry.format === 'cjs' ? 'node' : 'browser',
    minify: true,
  })
  const sizes = measureText(text)
  return { id: entry.id, library: entry.library, sizes, problems: entryProblems(entry, sizes, inputs) }
}

/** Builds and measures every bundle entry with `Bun.build` (minified, tree-shaken). */
export async function measureBundles(): Promise<readonly BundleMeasurement[]> {
  const entries = await bundleEntries(fileURLToPath(import.meta.resolve('ts-pattern')))
  const directory = mkdtempSync(join(tmpdir(), 'ts-match-bundle-'))
  try {
    const measurements: BundleMeasurement[] = []
    for (const [index, entry] of entries.entries()) measurements.push(await measureEntry(entry, directory, index))
    return measurements
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}
