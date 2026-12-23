/**
 * A no-cheating finding and its one-line form, `file:line [no-cheating/<kind>] message`.
 */
export type FindingKind =
  | 'suppression'
  | 'negative-assertion'
  | 'cast'
  | 'tsconfig'
  | 'lint-config'
  | 'budget'
  | 'test'
  | 'only-shrinks'
  | 'generated-file'

export interface Finding {
  readonly file: string
  readonly line?: number
  readonly id: FindingKind
  readonly message: string
}

export function formatFinding(finding: Finding) {
  return `${finding.file}:${finding.line ?? 1} [no-cheating/${finding.id}] ${finding.message}`
}

/** Type tests and diagnostic fixtures: files whose `@ts-expect-error` lines are the assertions. */
export const TYPE_TEST_FILE = /(?:^|\/)(?:__typecheck__|type-tests|diagnostics)\//u

/** Files that name the directives and modifiers on purpose: the checks and rules that look for them. */
export const SELF_DESCRIBING_FILE = /^(?:scripts\/no-cheating\/|eslint-rules\/)/u
