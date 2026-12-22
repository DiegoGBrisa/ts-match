import { PATTERN_TOKEN } from '../patterns/token.js'
import type { BuiltInPattern, MapEntryPattern } from '../types/index.js'
import { isObject, isPattern, ownPatternKeys, readProperty } from './core.js'

export interface PatternCaptureSummary {
  readonly hasSelect: boolean
  readonly hasCollect: boolean
  readonly collectNames: readonly PropertyKey[]
}

const EMPTY_CAPTURE_SUMMARY: PatternCaptureSummary = {
  hasSelect: false,
  hasCollect: false,
  collectNames: [],
}

const frozenSummaryCache = new WeakMap<BuiltInPattern, PatternCaptureSummary>()
const validatedContainerCache = new WeakSet<BuiltInPattern>()
const validatedRootPatternCache = new WeakSet<BuiltInPattern>()

const LEAF_PATTERN_KINDS = new Set<string>([
  'wildcard',
  'primitive',
  'nan',
  'finite',
  'integer',
  'regex',
  'date',
  'error',
  'regexp',
  'nullish',
  'falsy',
  'truthy',
  'temporal',
  'literal',
  'when',
  'instance-of',
])

function isLeafBuiltInPattern(pattern: BuiltInPattern) {
  return LEAF_PATTERN_KINDS.has(pattern[PATTERN_TOKEN])
}

function scanEntries(
  entries: readonly MapEntryPattern[],
  names: Set<PropertyKey>,
  flags: { hasSelect: boolean; hasCollect: boolean },
) {
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (!entry) continue
    scanPatternSummary(entry[0], names, flags)
    scanPatternSummary(entry[1], names, flags)
  }
}

function scanList(
  items: readonly unknown[],
  names: Set<PropertyKey>,
  flags: { hasSelect: boolean; hasCollect: boolean },
) {
  for (let index = 0; index < items.length; index += 1) {
    scanPatternSummary(items[index], names, flags)
  }
}

function scanBuiltInSummary(
  pattern: BuiltInPattern,
  names: Set<PropertyKey>,
  flags: { hasSelect: boolean; hasCollect: boolean },
) {
  if (isLeafBuiltInPattern(pattern)) return

  const cached = frozenSummaryCache.get(pattern)
  if (cached) {
    mergeCachedSummary(cached, names, flags)
    return
  }

  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'select') {
    flags.hasSelect = true
    scanPatternSummary(pattern.pattern, names, flags)
    return
  }
  if (kind === 'collect') {
    flags.hasCollect = true
    names.add(pattern.name)
    scanPatternSummary(pattern.pattern, names, flags)
    return
  }
  if ('pattern' in pattern) scanPatternSummary(pattern.pattern, names, flags)
  else if ('patterns' in pattern) scanList(pattern.patterns, names, flags)
  else if ('item' in pattern) scanPatternSummary(pattern.item, names, flags)
  else if ('items' in pattern) scanList(pattern.items, names, flags)
  else if (kind === 'map') {
    if (pattern.mode === 'homogeneous') {
      scanPatternSummary(pattern.key, names, flags)
      scanPatternSummary(pattern.value, names, flags)
    } else scanEntries(pattern.entries, names, flags)
  } else if ('key' in pattern && 'value' in pattern) {
    scanPatternSummary(pattern.key, names, flags)
    scanPatternSummary(pattern.value, names, flags)
  } else if ('values' in pattern) scanList(pattern.values, names, flags)
}

function mergeCachedSummary(
  cached: PatternCaptureSummary,
  names: Set<PropertyKey>,
  flags: { hasSelect: boolean; hasCollect: boolean },
) {
  if (cached.hasSelect) flags.hasSelect = true
  if (cached.hasCollect) flags.hasCollect = true
  for (let index = 0; index < cached.collectNames.length; index += 1) {
    const name = cached.collectNames[index]
    if (name !== undefined) names.add(name)
  }
}

function scanPatternSummary(
  pattern: unknown,
  names: Set<PropertyKey>,
  flags: { hasSelect: boolean; hasCollect: boolean },
) {
  if (!isObject(pattern)) return
  if (isPattern(pattern)) {
    scanBuiltInSummary(pattern, names, flags)
    return
  }
  if (Array.isArray(pattern)) {
    scanList(pattern, names, flags)
    return
  }
  const keys = ownPatternKeys(pattern)
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]
    if (key !== undefined) scanPatternSummary(readProperty(pattern, key), names, flags)
  }
}

function hasAnyCaptureInCollection(pattern: BuiltInPattern) {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'map') {
    if (pattern.mode === 'homogeneous') return hasAnyCapture(pattern.key) || hasAnyCapture(pattern.value)
    for (let index = 0; index < pattern.entries.length; index += 1) {
      const entry = pattern.entries[index]
      if (entry && (hasAnyCapture(entry[0]) || hasAnyCapture(entry[1]))) return true
    }
    return false
  }
  if ('key' in pattern && 'value' in pattern) return hasAnyCapture(pattern.key) || hasAnyCapture(pattern.value)
  if ('values' in pattern) return pattern.values.some(hasAnyCapture)
  return false
}

function hasAnyCaptureInBuiltIn(pattern: BuiltInPattern) {
  if (isLeafBuiltInPattern(pattern)) return false
  const cached = frozenSummaryCache.get(pattern)
  if (cached) return cached.hasSelect || cached.hasCollect

  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'select' || kind === 'collect') return true
  if ('pattern' in pattern) return hasAnyCapture(pattern.pattern)
  if ('patterns' in pattern) return pattern.patterns.some(hasAnyCapture)
  if ('item' in pattern) return hasAnyCapture(pattern.item)
  if ('items' in pattern) return pattern.items.some(hasAnyCapture)
  return hasAnyCaptureInCollection(pattern)
}

/**
 * Fast zero-allocation check for whether a pattern contains any `P.select` or `P.collect`.
 */
export function hasAnyCapture(pattern: unknown): boolean {
  if (!isObject(pattern)) return false
  if (isPattern(pattern)) return hasAnyCaptureInBuiltIn(pattern)
  if (Array.isArray(pattern)) {
    for (let index = 0; index < pattern.length; index += 1) {
      if (hasAnyCapture(pattern[index])) return true
    }
    return false
  }
  const stringKeys = Object.getOwnPropertyNames(pattern)
  for (let index = 0; index < stringKeys.length; index += 1) {
    const key = stringKeys[index]
    if (key !== undefined && hasAnyCapture(readProperty(pattern, key))) return true
  }
  const symbolKeys = Object.getOwnPropertySymbols(pattern)
  for (let index = 0; index < symbolKeys.length; index += 1) {
    const key = symbolKeys[index]
    if (key !== undefined && hasAnyCapture(readProperty(pattern, key))) return true
  }
  return false
}

/**
 * Summarizes whether a pattern contains `P.select(...)` or `P.collect(...)`.
 *
 * Built-in `P.*` patterns (which are always frozen at creation) are cached in a
 * `WeakMap` without invoking `Object.isFrozen` on the hot path.
 */
export function getPatternCaptureSummary(pattern: unknown): PatternCaptureSummary {
  if (!isObject(pattern)) return EMPTY_CAPTURE_SUMMARY
  if (isPattern(pattern)) {
    if (isLeafBuiltInPattern(pattern)) return EMPTY_CAPTURE_SUMMARY
    const cached = frozenSummaryCache.get(pattern)
    if (cached) return cached
  } else if (!hasAnyCapture(pattern)) {
    return EMPTY_CAPTURE_SUMMARY
  }

  const flags = { hasSelect: false, hasCollect: false }
  const names = new Set<PropertyKey>()
  scanPatternSummary(pattern, names, flags)
  const summary: PatternCaptureSummary =
    !flags.hasSelect && !flags.hasCollect
      ? EMPTY_CAPTURE_SUMMARY
      : { hasSelect: flags.hasSelect, hasCollect: flags.hasCollect, collectNames: [...names] }

  if (isPattern(pattern)) frozenSummaryCache.set(pattern, summary)
  return summary
}

export function isValidatedContainer(pattern: BuiltInPattern) {
  return validatedContainerCache.has(pattern)
}

export function markValidatedContainer(pattern: BuiltInPattern) {
  validatedContainerCache.add(pattern)
}

export function isValidatedRootPattern(pattern: unknown) {
  return isPattern(pattern) && validatedRootPatternCache.has(pattern)
}

export function markValidatedRootPattern(pattern: unknown) {
  if (isPattern(pattern)) validatedRootPatternCache.add(pattern)
}
