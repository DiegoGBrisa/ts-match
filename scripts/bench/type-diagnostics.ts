/** Metrics printed by `tsc --extendedDiagnostics` (TypeScript 5.x, 6.x and the native 7.x compiler). */
export interface TypeMetrics {
  readonly instantiations: number
  readonly types: number
  readonly memoryKb: number
  readonly checkSeconds: number
  readonly totalSeconds: number
}

const TS_ERROR_CODE = /error (TS\d+):/g

function metricLine(output: string, label: string): string | undefined {
  const line = output.split('\n').find((candidate) => candidate.trimStart().startsWith(`${label}:`))
  return line?.slice(line.indexOf(':') + 1).trim()
}

function requireNumber(output: string, label: string, suffix = '') {
  const raw = metricLine(output, label)
  const value =
    raw === undefined ? Number.NaN : Number(raw.endsWith(suffix) ? raw.slice(0, raw.length - suffix.length) : raw)
  if (!Number.isFinite(value)) throw new Error(`tsc --extendedDiagnostics output has no numeric "${label}" line`)
  return value
}

/**
 * Parses the `--extendedDiagnostics` block of a `tsc` run.
 *
 * @param output - Joined stdout and stderr of `tsc`.
 * @returns Instantiations, types, memory (KB) and check/total time (seconds).
 * @throws When a required line is missing, so a changed output format fails loudly.
 */
export function parseExtendedDiagnostics(output: string): TypeMetrics {
  return {
    instantiations: requireNumber(output, 'Instantiations'),
    types: requireNumber(output, 'Types'),
    memoryKb: requireNumber(output, 'Memory used', 'K'),
    checkSeconds: requireNumber(output, 'Check time', 's'),
    totalSeconds: requireNumber(output, 'Total time', 's'),
  }
}

/** Lists the distinct `TSxxxx` error codes in `tsc` output, sorted. */
export function errorCodes(output: string): readonly string[] {
  const codes = new Set<string>()
  for (const match of output.matchAll(TS_ERROR_CODE)) if (match[1] !== undefined) codes.add(match[1])
  return [...codes].sort()
}
