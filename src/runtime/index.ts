import { NORMAL_OPTIONS, isObject, isPattern, type MatchOptions } from './core.js'
import { selectedPayload, type SelectionState } from './selection.js'
import { getPatternCaptureSummary, hasAnyCapture, isDeeplyImmutableBuiltIn } from './pattern-cache.js'
import { validatePatternCaptureUsage } from './selection-rules.js'
import { matchBuiltInPattern } from './built-ins.js'
import { matchTuple, objectPatternMatches } from './object-structures.js'
import { describePatternMismatchWithMatcher, type MismatchDetail } from './mismatch.js'

export type { MismatchDetail }

export function describePatternMismatch(pattern: unknown, value: unknown): MismatchDetail {
  return describePatternMismatchWithMatcher(matchesPattern, pattern, value)
}

export function matchesPattern(
  value: unknown,
  pattern: unknown,
  selection: SelectionState | undefined = undefined,
  options: MatchOptions = NORMAL_OPTIONS,
): boolean {
  if (isPattern(pattern)) return matchBuiltInPattern(matchesPattern, value, pattern, selection, options)
  if (Array.isArray(pattern)) return matchTuple(matchesPattern, value, pattern, selection, options)
  if (isObject(pattern)) return objectPatternMatches(matchesPattern, value, pattern, selection, options)
  return Object.is(value, pattern)
}

/**
 * Matches a value while validating selection placement for assertion-style APIs.
 *
 * Use this internal helper for APIs that return only a boolean or assertion but
 * still need to enforce the same selection constraints as `match`.
 *
 * @param value - Candidate runtime value.
 * @param pattern - Pattern structure to evaluate.
 * @returns `true` when the value matches the pattern.
 * @see https://github.com/DiegoGBrisa/ts-match#ismatching
 */
export function matchesPatternWithSelectionValidation(value: unknown, pattern: unknown): boolean {
  if (!hasAnyCapture(pattern)) return matchesPattern(value, pattern)
  validatePatternCaptureUsage(pattern, true)
  const selection: SelectionState = { mode: 'none', anonymous: undefined, named: undefined, collected: undefined }
  return matchesPattern(value, pattern, selection)
}

/**
 * Creates a pre-analyzed reusable predicate for curried `isMatching(pattern)`.
 *
 * Transitively immutable built-in `P.*` patterns without captures avoid per-call
 * capture analysis and selection-state allocation on every invocation.
 */
export function createPatternMatcher(pattern: unknown) {
  if (!isObject(pattern)) {
    return (candidate: unknown) => Object.is(candidate, pattern)
  }
  if (isPattern(pattern)) {
    const summary = getPatternCaptureSummary(pattern)
    if (!summary.hasSelect && !summary.hasCollect && isDeeplyImmutableBuiltIn(pattern)) {
      return (candidate: unknown) => matchesPattern(candidate, pattern)
    }
  }
  return (candidate: unknown) => matchesPatternWithSelectionValidation(candidate, pattern)
}

/**
 * Result of trying one or more patterns against a value.
 *
 * `payload` is either the original value, an anonymous selection payload, a named
 * selection object, or `undefined` when no pattern matched.
 *
 * @see https://github.com/DiegoGBrisa/ts-match#handler-parameters-are-narrowed
 */
export interface MatchAttempt {
  readonly matched: boolean
  readonly payload: unknown
}

const UNMATCHED_ATTEMPT: MatchAttempt = { matched: false, payload: undefined }

/**
 * Evaluates a single pattern against a value without wrapping in an array.
 */
export function attemptSingleMatch(value: unknown, pattern: unknown): MatchAttempt {
  if (!hasAnyCapture(pattern)) {
    return matchesPattern(value, pattern) ? { matched: true, payload: value } : UNMATCHED_ATTEMPT
  }

  validatePatternCaptureUsage(pattern, true)
  const selection: SelectionState = { mode: 'none', anonymous: undefined, named: undefined, collected: undefined }
  if (!matchesPattern(value, pattern, selection)) return UNMATCHED_ATTEMPT

  if (selection.mode === 'anonymous') return { matched: true, payload: selection.anonymous }
  if (selection.mode === 'named') return { matched: true, payload: selectedPayload(selection) }
  return { matched: true, payload: value }
}

/**
 * Attempts to match a value against ordered branch patterns.
 *
 * The first successful pattern wins. Selection helpers transform the handler
 * payload; patterns without selections pass through the original matched value.
 *
 * @param value - Candidate runtime value from a match chain.
 * @param patterns - Ordered pattern alternatives from one branch.
 * @returns Match status and handler payload for the first successful pattern.
 * @see https://github.com/DiegoGBrisa/ts-match#withpattern-handler
 */
export function attemptMatch(value: unknown, patterns: readonly unknown[]): MatchAttempt {
  for (let index = 0; index < patterns.length; index += 1) {
    const attempt = attemptSingleMatch(value, patterns[index])
    if (attempt.matched) return attempt
  }

  return UNMATCHED_ATTEMPT
}
