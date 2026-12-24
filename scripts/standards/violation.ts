/** A single repository-standards finding, printed as `file message (detail)`. */
export interface Violation {
  readonly file: string
  readonly message: string
  readonly detail?: string
}

export function formatViolation(violation: Violation) {
  const detail = violation.detail === undefined ? '' : ` (${violation.detail})`
  return `${violation.file}:1 ${violation.message}${detail}`
}
