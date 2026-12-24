import { isMatching, P } from 'ts-match-stable'

/** Options passed to `Bun.build` (the subset these scripts use). */
export interface BunBuildOptions {
  readonly entrypoints: readonly string[]
  readonly format: 'esm' | 'cjs'
  readonly target: 'browser' | 'node'
  readonly minify: boolean
  readonly outdir?: string
}

/** Bundled output text and the input files that reached it. */
export interface BunBuildResult {
  readonly text: string
  readonly inputs: readonly string[]
}

function isCallable(value: unknown): value is (...args: readonly unknown[]) => unknown {
  return typeof value === 'function'
}

const buildOutputPattern = {
  success: true,
  outputs: P.array({ text: P.when(isCallable) }),
  metafile: { inputs: P.record(P.string, P.any) },
}

/**
 * Bundles entry points with `Bun.build` and returns the single output file.
 *
 * The repository has no Bun type declarations, so the global is read through
 * `globalThis` and the result is validated before use.
 *
 * @param options - Entry points, format, target and minification.
 * @returns Output text and the metafile input paths.
 * @throws When not running on Bun, when the build fails, or when it emits other than one file.
 */
export async function bunBuild(options: BunBuildOptions): Promise<BunBuildResult> {
  const bun: unknown = Reflect.get(globalThis, 'Bun')
  const build: unknown = typeof bun === 'object' && bun !== null ? Reflect.get(bun, 'build') : undefined
  if (!isCallable(build)) throw new Error('Bun.build is not available; run this script with bun')

  const result: unknown = await build.call(bun, { ...options, metafile: true })
  if (!isMatching(buildOutputPattern, result)) throw new Error(`Bun.build failed: ${String(result)}`)
  const [output, ...extra] = result.outputs
  if (output === undefined || extra.length > 0) throw new Error(`expected one bundle, got ${result.outputs.length}`)
  const text: unknown = await output.text.call(output)
  if (typeof text !== 'string') throw new Error('Bun.build output text is not a string')
  return { text, inputs: Object.keys(result.metafile.inputs) }
}
