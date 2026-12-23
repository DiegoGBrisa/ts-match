import { PATTERN_TOKEN } from '../patterns/token.js'
import type { BuiltInPattern, OptionalPattern } from '../types/index.js'
import { exactOptions, type MatchOptions, repeatedOptions } from './core.js'
import {
  captureAnonymous,
  captureCollected,
  captureNamed,
  checkpointSelection,
  cloneSelection,
  commitSelection,
  restoreSelection,
  type SelectionState,
} from './selection.js'
import { captureUndefinedSelections } from './undefined-captures.js'
import { matchPrimitivePattern } from './primitive-built-ins.js'
import {
  assertNoArraySelection,
  assertNoCollect,
  assertNoCollectInsideExclude,
  assertNoMapSelection,
  assertNoSelect,
  assertNoSetSelection,
  ensureCollectedArrays,
  isValidatedContainer,
  markValidatedContainer,
} from './selection-rules.js'
import { matchTuple, type PatternMatcher } from './object-structures.js'
import {
  homogeneousMapMatches,
  homogeneousSetMatches,
  requiredMapEntriesMatch,
  requiredSetValuesMatch,
} from './map-set-structures.js'
import { matchRecordPattern } from './record-built-ins.js'

/**
 * Evaluates a `P.union(...)` helper.
 *
 * Union alternatives are tested left to right. Selection state is cloned for each
 * branch and committed only from the successful alternative.
 */
function matchUnionPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  if (pattern[PATTERN_TOKEN] !== 'union') return undefined

  for (let index = 0; index < pattern.patterns.length; index += 1) {
    const option = pattern.patterns[index]
    if (!selection) {
      if (matcher(value, option, undefined, options)) return true
      continue
    }

    const branchSelection = cloneSelection(selection)
    if (matcher(value, option, branchSelection, options)) {
      commitSelection(selection, branchSelection)
      return true
    }
  }
  return false
}

/**
 * Evaluates a `P.intersection(...)` helper.
 *
 * Every constituent pattern must match the same value. Captures are recorded in
 * place with a lightweight checkpoint and rolled back if any member fails.
 */
function matchIntersectionPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  if (pattern[PATTERN_TOKEN] !== 'intersection') return undefined

  if (!selection) {
    for (let index = 0; index < pattern.patterns.length; index += 1) {
      if (!matcher(value, pattern.patterns[index], undefined, options)) return false
    }
    return true
  }

  const checkpoint = checkpointSelection(selection)
  for (let index = 0; index < pattern.patterns.length; index += 1) {
    if (!matcher(value, pattern.patterns[index], selection, options)) {
      restoreSelection(selection, checkpoint)
      return false
    }
  }
  return true
}

/**
 * Evaluates unary wrapper helpers such as `P.exclude`, `P.optional`, and `P.exact`.
 */
function matchUnaryPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'exclude') {
    if (!isValidatedContainer(pattern)) {
      assertNoSelect(pattern.pattern, 'P.exclude(pattern) cannot contain P.select(...).')
      assertNoCollect(pattern.pattern, 'P.exclude(pattern) cannot contain P.collect(...).')
      markValidatedContainer(pattern)
    }
    return !matcher(value, pattern.pattern, undefined, options)
  }
  if (kind === 'optional') return matchOptionalPattern(matcher, value, pattern, selection, options)
  if (kind === 'exact') return matcher(value, pattern.pattern, selection, exactOptions(options))
  return undefined
}

/**
 * Evaluates a `P.optional(...)` helper against a direct value.
 */
function matchOptionalPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: OptionalPattern<unknown>,
  selection: SelectionState | undefined,
  options: MatchOptions,
) {
  if (value !== undefined) return matcher(value, pattern.pattern, selection, options)
  if (selection) captureUndefinedSelections(pattern.pattern, selection, options)
  return true
}

/**
 * Evaluates repeated array helpers against every array item.
 */
function matchArrayItems(
  matcher: PatternMatcher,
  value: unknown,
  itemPattern: unknown,
  requireNonEmpty: boolean,
  selection: SelectionState | undefined,
  options: MatchOptions,
) {
  if (!Array.isArray(value) || (requireNonEmpty && value.length === 0)) return false
  const itemOptions = repeatedOptions(options)
  for (let index = 0; index < value.length; index += 1) {
    if (!matcher(value[index], itemPattern, selection, itemOptions)) return false
  }
  if (selection) ensureCollectedArrays(selection, itemPattern)
  return true
}

/**
 * Evaluates built-in array, non-empty-array, tuple, and rest helpers.
 */
function matchCollectionPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'array') {
    if (!isValidatedContainer(pattern)) {
      assertNoArraySelection(pattern.item, 'array')
      assertNoCollectInsideExclude(pattern.item)
      markValidatedContainer(pattern)
    }
    return matchArrayItems(matcher, value, pattern.item, false, selection, options)
  }
  if (kind === 'non-empty-array') {
    if (!isValidatedContainer(pattern)) {
      assertNoArraySelection(pattern.item, 'nonEmptyArray')
      assertNoCollectInsideExclude(pattern.item)
      markValidatedContainer(pattern)
    }
    return matchArrayItems(matcher, value, pattern.item, true, selection, options)
  }
  if (kind === 'tuple') return matchTuple(matcher, value, pattern.items, selection, options)
  if (kind === 'rest') throw new TypeError('P.rest(pattern) can only be used inside tuple patterns.')
  return undefined
}

/**
 * Evaluates predicate, instance, and selection helpers.
 */
function matchSelectionPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'when') return pattern.predicate(value)
  if (kind === 'instance-of') return value instanceof pattern.constructor
  if (kind === 'collect') {
    if (!options.allowCollect)
      throw new TypeError('P.collect(name, pattern) can only be used inside repeated containers.')
    if (!matcher(value, pattern.pattern, selection, options)) return false
    if (selection) captureCollected(selection, pattern.name, value)
    return true
  }
  if (kind !== 'select') return undefined

  if (!matcher(value, pattern.pattern, selection, options)) return false
  if (!selection) return true
  if (pattern.name === undefined) captureAnonymous(selection, value)
  else captureNamed(selection, pattern.name, value)
  return true
}

/**
 * Evaluates Map and Set helpers.
 */
function matchMapOrSetPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
): boolean | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'map') {
    if (!isValidatedContainer(pattern)) {
      assertNoMapSelection(pattern)
      assertNoCollectInsideExclude(pattern)
      markValidatedContainer(pattern)
    }
    if (pattern.mode === 'homogeneous')
      return homogeneousMapMatches(matcher, value, pattern.key, pattern.value, selection, options)
    return requiredMapEntriesMatch(matcher, value, pattern.entries, selection, options)
  }

  if (kind !== 'set') return undefined
  if (!isValidatedContainer(pattern)) {
    assertNoSetSelection(pattern)
    assertNoCollectInsideExclude(pattern)
    markValidatedContainer(pattern)
  }
  if (pattern.mode === 'homogeneous')
    return homogeneousSetMatches(matcher, value, pattern.values[0], selection, options)
  return requiredSetValuesMatch(matcher, value, pattern.values, selection, options)
}

/**
 * Dispatches a built-in pattern helper to the specialized runtime matcher.
 */
export function matchBuiltInPattern(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  selection: SelectionState | undefined,
  options: MatchOptions,
) {
  const primitive = matchPrimitivePattern(value, pattern)
  if (primitive !== undefined) return primitive

  const union = matchUnionPattern(matcher, value, pattern, selection, options)
  if (union !== undefined) return union

  const intersection = matchIntersectionPattern(matcher, value, pattern, selection, options)
  if (intersection !== undefined) return intersection

  const unary = matchUnaryPattern(matcher, value, pattern, selection, options)
  if (unary !== undefined) return unary

  const collection = matchCollectionPattern(matcher, value, pattern, selection, options)
  if (collection !== undefined) return collection

  const selected = matchSelectionPattern(matcher, value, pattern, selection, options)
  if (selected !== undefined) return selected

  const mapOrSet = matchMapOrSetPattern(matcher, value, pattern, selection, options)
  if (mapOrSet !== undefined) return mapOrSet

  return matchRecordPattern(matcher, value, pattern, selection, options) ?? false
}
