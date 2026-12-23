/**
 * New inline suppressions (`suppression`) and silencing casts (`cast`), compared with the same file
 * at the base commit. ESLint disable directives, `@ts-ignore` and `@ts-nocheck` are new suppressions
 * anywhere; `@ts-expect-error` is one outside the type tests and diagnostic fixtures, where it is
 * the assertion itself. `as any`, `as unknown as` and `as never` are silencing casts outside the
 * type tests. Existing ones are left to the lint rules; the gate stops new ones from slipping in,
 * including in files lint does not cover.
 */
import { addedLines } from './added-lines.js'
import { type Finding, SELF_DESCRIBING_FILE, TYPE_TEST_FILE } from './findings.js'

const CODE_FILE = /\.[cm]?[jt]sx?$/u
const DIRECTIVE =
  /(?:\/\/|\/\*|^\s*\*|<!--)\s*(?<directive>eslint-disable(?:-next-line|-line)?|eslint-enable|@ts-ignore|@ts-expect-error|@ts-nocheck|fallow-ignore(?:-next-line|-file)?)\b/u
const TYPESCRIPT_FILE = /\.[cm]?tsx?$/u
const SILENCING_CAST = /\bas\s+(?<cast>any|never|unknown\s+as)\b/u

interface Suppression {
  readonly line: number
  readonly directive: string
  readonly text: string
}

function isSuppressionCandidate(file: string) {
  return CODE_FILE.test(file) && !SELF_DESCRIBING_FILE.test(file)
}

/** Directives that count in this file: `@ts-expect-error` is an assertion in a type test. */
function countsAsSuppression(file: string, directive: string) {
  return directive !== '@ts-expect-error' || !TYPE_TEST_FILE.test(file)
}

export function suppressions(text: string) {
  const found: Suppression[] = text.split('\n').flatMap((line, index) => {
    const directive = DIRECTIVE.exec(line)?.groups?.['directive']
    return directive === undefined ? [] : [{ line: index + 1, directive, text: line.trim() }]
  })
  return found
}

function newDirectives(file: string, before: string | undefined, after: string) {
  const remaining = new Map<string, number>()
  for (const existing of suppressions(before ?? '')) {
    remaining.set(existing.text, (remaining.get(existing.text) ?? 0) + 1)
  }
  return suppressions(after).flatMap((suppression) => {
    const left = remaining.get(suppression.text) ?? 0
    if (left > 0) {
      remaining.set(suppression.text, left - 1)
      return []
    }
    if (!countsAsSuppression(file, suppression.directive)) return []
    const finding: Finding = {
      file,
      line: suppression.line,
      id: 'suppression',
      message: `new ${suppression.directive} comment; fix the code or the shared config instead`,
    }
    return [finding]
  })
}

/** Casts that turn the type checker off for a value, added since `before`. */
function silencingCasts(file: string, before: string | undefined, after: string) {
  if (!TYPESCRIPT_FILE.test(file) || TYPE_TEST_FILE.test(file)) return []
  return addedLines(before, after).flatMap((added) => {
    const cast = SILENCING_CAST.exec(added.text)?.groups?.['cast']
    if (cast === undefined) return []
    const finding: Finding = {
      file,
      line: added.line,
      id: 'cast',
      message: `new \`as ${cast.replaceAll(/\s+/gu, ' ')}\` cast; type the value instead`,
    }
    return [finding]
  })
}

/** Suppressions and silencing casts in `after` beyond those `before` had. */
export function newSuppressions(file: string, before: string | undefined, after: string) {
  if (!isSuppressionCandidate(file)) return []
  return [...newDirectives(file, before, after), ...silencingCasts(file, before, after)]
}
