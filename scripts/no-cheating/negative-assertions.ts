/**
 * Removed negative type assertions (`negative-assertion`). In a type test (`__typecheck__/`,
 * `type-tests/`) or a diagnostic fixture (`diagnostics/`), a `@ts-expect-error` line asserts that
 * the line below it fails to compile. Removing one while the file still exists drops that
 * assertion, and makes a type that should reject code accept it unnoticed.
 *
 * A removal passes when the same `@ts-expect-error` line was added elsewhere in the same change (a
 * moved assertion, in this file or another fixture), or when the change also edits the diagnostic
 * expectations (`diagnostics/` or `scripts/check-diagnostics.ts`), where a reworded or reshaped
 * error is reviewed as a whole.
 */
import { addedLines, removedLines } from './added-lines.js'
import { type Finding, TYPE_TEST_FILE } from './findings.js'

const EXPECT_ERROR = /@ts-expect-error\b/u
const DIAGNOSTIC_EXPECTATIONS = /^(?:diagnostics\/|scripts\/check-diagnostics\.ts$)/u

export interface FixtureChange {
  readonly file: string
  readonly before: string | undefined
  readonly after: string | undefined
}

function expectErrorLines(lines: readonly string[]) {
  return lines.filter((line) => EXPECT_ERROR.test(line))
}

/** Counts of `@ts-expect-error` lines (trimmed text) added across every fixture in the change. */
function addedAssertions(changes: readonly FixtureChange[]) {
  const counts = new Map<string, number>()
  for (const change of changes) {
    if (change.after === undefined) continue
    const added = expectErrorLines(addedLines(change.before, change.after).map((line) => line.text.trim()))
    for (const text of added) counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  return counts
}

export function negativeAssertionFindings(changes: readonly FixtureChange[]) {
  if (changes.some((change) => DIAGNOSTIC_EXPECTATIONS.test(change.file) && change.before !== change.after)) {
    return []
  }
  const fixtures = changes.filter((change) => TYPE_TEST_FILE.test(change.file))
  const added = addedAssertions(fixtures)
  return fixtures.flatMap((change) => {
    if (change.before === undefined || change.after === undefined) return []
    const removed = expectErrorLines(removedLines(change.before, change.after))
    const unmatched = removed.filter((text) => {
      const left = added.get(text) ?? 0
      if (left === 0) return true
      added.set(text, left - 1)
      return false
    })
    if (unmatched.length === 0) return []
    const finding: Finding = {
      file: change.file,
      id: 'negative-assertion',
      message: `${unmatched.length} @ts-expect-error assertion(s) removed while the fixture still exists; keep the assertion, or move it`,
    }
    return [finding]
  })
}
