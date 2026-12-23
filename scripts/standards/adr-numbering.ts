/**
 * ADR numbers are unique and contiguous from 0001, and every file under `docs/adr/` is named
 * `NNNN-lowercase-words.md`. A second ADR with a taken number makes "ADR 0003" mean two decisions,
 * and every reference to either one becomes a guess.
 */
import type { Violation } from './violation.js'

export const ADR_DIRECTORY = 'docs/adr'
const ADR_FILE = /^(?<number>\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u
const NUMBER_WIDTH = 4

export function isAdrFile(file: string) {
  return file.startsWith(`${ADR_DIRECTORY}/`) && file.endsWith('.md')
}

/** `names` are the Markdown file names in `docs/adr`. */
export function collectAdrNumberingViolations(names: readonly string[]) {
  const violations: Violation[] = []
  const byNumber = new Map<string, string[]>()
  for (const name of [...names].sort()) {
    const number = ADR_FILE.exec(name)?.groups?.['number']
    if (number === undefined) {
      violations.push({
        file: `${ADR_DIRECTORY}/${name}`,
        message: 'Name an ADR file NNNN-lowercase-words.md with the next free four-digit number.',
      })
      continue
    }
    byNumber.set(number, [...(byNumber.get(number) ?? []), name])
  }
  for (const [number, files] of byNumber) {
    if (files.length === 1) continue
    violations.push({
      file: ADR_DIRECTORY,
      detail: files.join(', '),
      message: `ADR number ${number} is taken more than once. Give the newer ADR the next free number and update every reference to it.`,
    })
  }
  const highest = Math.max(0, ...[...byNumber.keys()].map(Number))
  for (let number = 1; number < highest; number += 1) {
    const padded = String(number).padStart(NUMBER_WIDTH, '0')
    if (!byNumber.has(padded)) {
      violations.push({
        file: ADR_DIRECTORY,
        detail: padded,
        message: 'ADR numbers are contiguous. Use the lowest free number for the next ADR.',
      })
    }
  }
  return violations
}
