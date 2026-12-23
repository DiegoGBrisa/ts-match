import { isMatching, P } from 'ts-match-stable'

/**
 * The committed deterministic benchmark results `bun run docs:benchmarks` writes. The blast radius
 * diffs each one between the base branch and the working tree.
 */
export const BENCHMARK_RESULT_FILES = ['benchmarks/results/types.json', 'benchmarks/results/bundle.json'] as const

const MAX_ROWS_PER_FILE = 40
const RUNTIME_LOG_LINES = 40
const PERCENT = 100
const PERCENT_DIGITS = 1
const isRecord = isMatching(P.record(P.string, P.any))
const isNamed = isMatching({ name: P.string })

export interface ResultFile {
  readonly current?: string
  readonly path: string
  readonly previous?: string
}

interface DeltaRow {
  readonly after: number | undefined
  readonly before: number | undefined
  readonly metric: string
}

/** Every number in a JSON document by its dotted path; array items go by their `name` when they have one. */
export function numericLeaves(value: unknown, prefix = '', leaves = new Map<string, number>()) {
  const join = (key: string) => (prefix.length === 0 ? key : `${prefix}.${key}`)
  if (typeof value === 'number') {
    leaves.set(prefix, value)
  } else if (Array.isArray(value)) {
    const items: readonly unknown[] = value
    for (const [index, item] of items.entries()) {
      numericLeaves(item, join(isNamed(item) ? item.name : String(index)), leaves)
    }
  } else if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      numericLeaves(child, join(key), leaves)
    }
  }
  return leaves
}

function parseLeaves(text: string | undefined) {
  if (text === undefined) {
    return new Map<string, number>()
  }
  const value: unknown = JSON.parse(text)
  return numericLeaves(value)
}

function relativeChange(row: DeltaRow) {
  if (row.before === undefined || row.after === undefined || row.before === 0) {
    return Number.POSITIVE_INFINITY
  }
  return Math.abs(row.after - row.before) / Math.abs(row.before)
}

/** The metrics that differ between two result files, largest relative change first. */
export function resultDeltas(previous: string | undefined, current: string | undefined) {
  const before = parseLeaves(previous)
  const after = parseLeaves(current)
  const metrics = [...new Set([...before.keys(), ...after.keys()])]
  return metrics
    .map((metric) => ({ after: after.get(metric), before: before.get(metric), metric }))
    .filter((row) => row.before !== row.after)
    .sort((left, right) => relativeChange(right) - relativeChange(left) || left.metric.localeCompare(right.metric))
}

function formatNumber(value: number | undefined) {
  return value === undefined ? '—' : value.toLocaleString('en-US')
}

function formatChange(row: DeltaRow) {
  if (row.before === undefined) return 'new'
  if (row.after === undefined) return 'removed'
  if (row.before === 0) return 'from 0'
  const percent = ((row.after - row.before) / Math.abs(row.before)) * PERCENT
  return `${percent > 0 ? '+' : ''}${percent.toFixed(PERCENT_DIGITS)}%`
}

function fileSection(file: ResultFile, base: string) {
  if (file.previous === undefined && file.current === undefined) {
    return [`- \`${file.path}\`: not generated yet.`]
  }
  let rows: readonly DeltaRow[]
  try {
    rows = resultDeltas(file.previous, file.current)
  } catch {
    return [`- \`${file.path}\`: could not be read as JSON.`]
  }
  const [largest] = rows
  if (largest === undefined) {
    return [`- \`${file.path}\`: no change.`]
  }
  const shown = rows.slice(0, MAX_ROWS_PER_FILE)
  const hidden = rows.length - shown.length
  return [
    `- \`${file.path}\`: ${String(rows.length)} metric(s) changed, largest ${formatChange(largest)}`,
    '',
    `| Metric | \`${base}\` | This PR | Change |`,
    '| --- | ---: | ---: | ---: |',
    ...shown.map(
      (row) =>
        `| \`${row.metric}\` | ${formatNumber(row.before)} | ${formatNumber(row.after)} | ${formatChange(row)} |`,
    ),
    ...(hidden > 0 ? [`| … and ${String(hidden)} more | | | |`] : []),
    '',
  ]
}

function runtimeSection(runtimeLog: string | undefined) {
  if (runtimeLog === undefined) {
    return ['- Runtime: the gate ran no runtime benchmark check.']
  }
  const lines = runtimeLog.trimEnd().split('\n').slice(-RUNTIME_LOG_LINES)
  return [
    '<details><summary>Runtime ratios from the gate run</summary>',
    '',
    '```text',
    ...lines,
    '```',
    '',
    '</details>',
  ]
}

/** The report section with type and bundle deltas against `base` and the runtime check's output. */
export function renderBenchmarkDeltas(input: {
  readonly base: string
  readonly files: readonly ResultFile[]
  readonly runtimeLog: string | undefined
}) {
  return [
    `### Type, bundle and runtime deltas vs \`${input.base}\``,
    '',
    ...input.files.flatMap((file) => fileSection(file, input.base)),
    ...runtimeSection(input.runtimeLog),
    '',
  ]
}

/** One line per result file for the PR body summary. */
export function benchmarkSummary(files: readonly ResultFile[]) {
  return files.map((file) => fileSection(file, '').at(0) ?? '')
}
