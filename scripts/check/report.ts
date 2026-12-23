/**
 * What a run reports: .tmp/check/report.json, the one-line summary and the failure output.
 */
import { readFile } from 'node:fs/promises'
import { P, isMatching } from 'ts-match-stable'
import { capFindings, parseFindings } from './findings.js'
import type { CheckGate, CheckStep } from './step-model.js'

export const CHECK_OUTPUT_DIRECTORY = '.tmp/check'
export const REPORT_FILE = `${CHECK_OUTPUT_DIRECTORY}/report.json`
const MILLISECONDS_PER_SECOND = 1000

export type StepStatus = 'passed' | 'failed' | 'cached' | 'blocked' | 'unchanged' | 'skipped'

export interface StepReport {
  readonly id: string
  readonly status: StepStatus
  /** Offset from the start of the run. */
  readonly startMs: number
  readonly durationMs: number
  readonly exitCode: number | null
  readonly log: string
  readonly commands: readonly string[]
  /** Why a skipped step did not run. */
  readonly note?: string
}

export interface RunReport {
  readonly gate: string
  readonly ok: boolean
  readonly startedAt: string
  readonly durationMs: number
  readonly concurrency: number
  readonly cores: number
  readonly changedOnly: boolean
  readonly steps: readonly StepReport[]
}

export function logPath(id: string) {
  return `${CHECK_OUTPUT_DIRECTORY}/${id.replaceAll(':', '-')}.log`
}

export function seconds(milliseconds: number) {
  return `${(milliseconds / MILLISECONDS_PER_SECOND).toFixed(1)}s`
}

function extrasSuffix(reports: readonly StepReport[]) {
  const count = (status: StepStatus) => reports.filter((report) => report.status === status).length
  const cached = count('cached')
  const unchanged = count('unchanged')
  const skipped = reports.filter((report) => report.status === 'skipped').map((report) => report.id)
  const extras = [
    cached > 0 ? `${cached} cached` : '',
    unchanged > 0 ? `${unchanged} with no changed files` : '',
    skipped.length > 0 ? `skipped until their package.json script exists: ${skipped.join(', ')}` : '',
  ].filter(Boolean)
  return extras.length === 0 ? '' : ` (${extras.join('; ')})`
}

/** `check: 20 steps passed in 41.2s`, or which steps failed. */
export function summaryLine(gate: string, reports: readonly StepReport[], durationMs: number) {
  const failed = reports.filter((report) => report.status === 'failed')
  const suffix = extrasSuffix(reports)
  if (failed.length === 0) {
    const ran = reports.filter((report) => report.status !== 'unchanged' && report.status !== 'skipped').length
    return `${gate}: ${ran} ${ran === 1 ? 'step' : 'steps'} passed in ${seconds(durationMs)}${suffix}`
  }
  const blocked = reports.filter((report) => report.status === 'blocked').length
  const notRun = blocked > 0 ? `; ${blocked} not run` : ''
  const ids = failed.map((report) => report.id).join(', ')
  return `${gate}: ${failed.length} of ${reports.length} steps failed (${ids}) in ${seconds(durationMs)}${notRun}${suffix}`
}

/** The failed step's header, its findings (capped), and the fix hint. */
export async function failureOutput(step: CheckStep, report: StepReport) {
  const log = await readFile(report.log, 'utf8').catch(() => '')
  const findings = capFindings(parseFindings(step.findings, log), report.log)
  return [
    `FAIL ${step.id} (${seconds(report.durationMs)}, exit ${String(report.exitCode)}, log ${report.log})`,
    ...findings,
    `fix: ${step.hint}`,
  ]
}

export function formatStepList(gate: CheckGate, gates: readonly CheckGate[], selected: readonly CheckStep[]) {
  const width = Math.max(...selected.map((step) => step.id.length))
  const lines = [`${gate.id}: ${gate.summary}`]
  for (const step of selected) {
    const after = step.dependsOn ?? []
    const dependencies = after.length === 0 ? '' : ` (after ${after.join(', ')})`
    const changed = step.changedFiles === undefined ? '' : ' [--changed]'
    lines.push(`  ${step.id.padEnd(width)}  ${step.summary}${dependencies}${changed}`)
  }
  lines.push(`gates: ${gates.map((entry) => entry.id).join(', ')}`)
  return lines.join('\n')
}

const STEP_DURATION = { id: P.string, durationMs: P.number, status: P.string }

/** Step durations from a report, skipping cached ones (they say nothing about the real cost). */
export function reportDurations(report: unknown) {
  const durations = new Map<string, number>()
  if (!isMatching({ steps: P.array(P._) }, report)) return durations
  for (const entry of report.steps) {
    if (!isMatching(STEP_DURATION, entry) || entry.status === 'cached') continue
    durations.set(entry.id, entry.durationMs)
  }
  return durations
}
