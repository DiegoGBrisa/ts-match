import { PATTERN_TOKEN } from '../patterns/token.js'
import type { BuiltInPattern, MapEntryPattern } from '../types/index.js'
import { isObject, isPattern, ownPatternKeys, readProperty } from './core.js'

export interface PatternCaptureSummary {
  readonly hasSelect: boolean
  readonly hasCollect: boolean
  readonly collectNames: readonly PropertyKey[]
}

interface ScanFlags {
  hasSelect: boolean
  hasCollect: boolean
  immutable: boolean
}

const CYCLE_GUARD_DEPTH = 8

const EMPTY_CAPTURE_SUMMARY: PatternCaptureSummary = {
  hasSelect: false,
  hasCollect: false,
  collectNames: [],
}

const frozenSummaryCache = new WeakMap<BuiltInPattern, PatternCaptureSummary>()
const deeplyImmutableCache = new WeakSet<BuiltInPattern>()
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

function hasOwnDataDescriptor(target: object, key: PropertyKey) {
  const descriptor = Object.getOwnPropertyDescriptor(target, key)
  return descriptor !== undefined && descriptor.get === undefined && descriptor.set === undefined
}

function scanEntries(
  entries: readonly MapEntryPattern[],
  names: Set<PropertyKey>,
  flags: ScanFlags,
  depth: number,
  seen: Set<object> | undefined,
) {
  if (!Object.isFrozen(entries)) flags.immutable = false
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (!entry) continue
    if (!Object.isFrozen(entry)) flags.immutable = false
    scanPatternSummary(entry[0], names, flags, depth + 1, seen)
    scanPatternSummary(entry[1], names, flags, depth + 1, seen)
  }
}

function scanList(
  items: readonly unknown[],
  names: Set<PropertyKey>,
  flags: ScanFlags,
  depth: number,
  seen: Set<object> | undefined,
) {
  if (!Object.isFrozen(items)) flags.immutable = false
  const checkAccessors = flags.immutable
  for (let index = 0; index < items.length; index += 1) {
    if (checkAccessors && !hasOwnDataDescriptor(items, index)) flags.immutable = false
    scanPatternSummary(items[index], names, flags, depth + 1, seen)
  }
}

function mergeCachedSummary(cached: PatternCaptureSummary, names: Set<PropertyKey>, flags: ScanFlags) {
  if (cached.hasSelect) flags.hasSelect = true
  if (cached.hasCollect) flags.hasCollect = true
  for (let index = 0; index < cached.collectNames.length; index += 1) {
    const name = cached.collectNames[index]
    if (name !== undefined) names.add(name)
  }
}

function scanBuiltInChildren(
  pattern: BuiltInPattern,
  names: Set<PropertyKey>,
  flags: ScanFlags,
  depth: number,
  seen: Set<object> | undefined,
) {
  const kind = pattern[PATTERN_TOKEN]
  if ('pattern' in pattern) scanPatternSummary(pattern.pattern, names, flags, depth + 1, seen)
  else if ('patterns' in pattern) scanList(pattern.patterns, names, flags, depth + 1, seen)
  else if ('item' in pattern) scanPatternSummary(pattern.item, names, flags, depth + 1, seen)
  else if ('items' in pattern) scanList(pattern.items, names, flags, depth + 1, seen)
  else if (kind === 'map') {
    if (pattern.mode === 'homogeneous') {
      scanPatternSummary(pattern.key, names, flags, depth + 1, seen)
      scanPatternSummary(pattern.value, names, flags, depth + 1, seen)
    } else scanEntries(pattern.entries, names, flags, depth + 1, seen)
  } else if ('key' in pattern && 'value' in pattern) {
    scanPatternSummary(pattern.key, names, flags, depth + 1, seen)
    scanPatternSummary(pattern.value, names, flags, depth + 1, seen)
  } else if ('values' in pattern) scanList(pattern.values, names, flags, depth + 1, seen)
}

function scanBuiltInSummary(
  pattern: BuiltInPattern,
  names: Set<PropertyKey>,
  flags: ScanFlags,
  depth: number,
  seen: Set<object> | undefined,
) {
  if (isLeafBuiltInPattern(pattern)) return

  const cached = frozenSummaryCache.get(pattern)
  if (cached) {
    mergeCachedSummary(cached, names, flags)
    return
  }

  if (!Object.isFrozen(pattern)) flags.immutable = false

  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'select') {
    flags.hasSelect = true
    scanPatternSummary(pattern.pattern, names, flags, depth + 1, seen)
    return
  }
  if (kind === 'collect') {
    flags.hasCollect = true
    names.add(pattern.name)
    scanPatternSummary(pattern.pattern, names, flags, depth + 1, seen)
    return
  }
  scanBuiltInChildren(pattern, names, flags, depth, seen)
}

function scanPatternSummary(
  pattern: unknown,
  names: Set<PropertyKey>,
  flags: ScanFlags,
  depth: number,
  seen: Set<object> | undefined,
): void {
  if (!isObject(pattern)) return
  if (isPattern(pattern)) {
    scanBuiltInSummary(pattern, names, flags, depth, seen)
    return
  }
  const isFunction = typeof pattern === 'function'
  let visited = seen
  if (isFunction || depth >= CYCLE_GUARD_DEPTH) {
    visited ??= new Set<object>()
    if (visited.has(pattern)) return
    visited.add(pattern)
  }
  if (isFunction || !Object.isFrozen(pattern)) flags.immutable = false
  if (Array.isArray(pattern)) {
    scanList(pattern, names, flags, depth, visited)
    return
  }
  const checkAccessors = flags.immutable
  const keys = ownPatternKeys(pattern)
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]
    if (key === undefined) continue
    if (checkAccessors && !hasOwnDataDescriptor(pattern, key)) flags.immutable = false
    scanPatternSummary(readProperty(pattern, key), names, flags, depth + 1, visited)
  }
}

function hasAnyCaptureInList(items: readonly unknown[], depth: number, seen: Set<object> | undefined) {
  for (let index = 0; index < items.length; index += 1) {
    if (hasAnyCaptureAt(items[index], depth + 1, seen)) return true
  }
  return false
}

function hasAnyCaptureInCollection(pattern: BuiltInPattern, depth: number, seen: Set<object> | undefined) {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'map') {
    if (pattern.mode === 'homogeneous') {
      return hasAnyCaptureAt(pattern.key, depth + 1, seen) || hasAnyCaptureAt(pattern.value, depth + 1, seen)
    }
    for (let index = 0; index < pattern.entries.length; index += 1) {
      const entry = pattern.entries[index]
      if (entry && (hasAnyCaptureAt(entry[0], depth + 1, seen) || hasAnyCaptureAt(entry[1], depth + 1, seen))) {
        return true
      }
    }
    return false
  }
  if ('key' in pattern && 'value' in pattern) {
    return hasAnyCaptureAt(pattern.key, depth + 1, seen) || hasAnyCaptureAt(pattern.value, depth + 1, seen)
  }
  if ('values' in pattern) return hasAnyCaptureInList(pattern.values, depth, seen)
  return false
}

function hasAnyCaptureInBuiltIn(pattern: BuiltInPattern, depth: number, seen: Set<object> | undefined) {
  if (isLeafBuiltInPattern(pattern)) return false
  const cached = frozenSummaryCache.get(pattern)
  if (cached) return cached.hasSelect || cached.hasCollect

  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'select' || kind === 'collect') return true
  if ('pattern' in pattern) return hasAnyCaptureAt(pattern.pattern, depth + 1, seen)
  if ('patterns' in pattern) return hasAnyCaptureInList(pattern.patterns, depth, seen)
  if ('item' in pattern) return hasAnyCaptureAt(pattern.item, depth + 1, seen)
  if ('items' in pattern) return hasAnyCaptureInList(pattern.items, depth, seen)
  return hasAnyCaptureInCollection(pattern, depth, seen)
}

function hasAnyCaptureAt(pattern: unknown, depth: number, seen: Set<object> | undefined): boolean {
  if (!isObject(pattern)) return false
  if (isPattern(pattern)) return hasAnyCaptureInBuiltIn(pattern, depth, seen)
  let visited = seen
  if (typeof pattern === 'function' || depth >= CYCLE_GUARD_DEPTH) {
    visited ??= new Set<object>()
    if (visited.has(pattern)) return false
    visited.add(pattern)
  }
  if (Array.isArray(pattern)) return hasAnyCaptureInList(pattern, depth, visited)
  const stringKeys = Object.getOwnPropertyNames(pattern)
  for (let index = 0; index < stringKeys.length; index += 1) {
    const key = stringKeys[index]
    if (key !== undefined && hasAnyCaptureAt(readProperty(pattern, key), depth + 1, visited)) return true
  }
  const symbolKeys = Object.getOwnPropertySymbols(pattern)
  for (let index = 0; index < symbolKeys.length; index += 1) {
    const key = symbolKeys[index]
    if (key !== undefined && hasAnyCaptureAt(readProperty(pattern, key), depth + 1, visited)) return true
  }
  return false
}

/**
 * Fast zero-allocation check for whether a pattern contains any `P.select` or `P.collect`.
 */
export function hasAnyCapture(pattern: unknown): boolean {
  return hasAnyCaptureAt(pattern, 0, undefined)
}

/**
 * Summarizes whether a pattern contains `P.select(...)` or `P.collect(...)`.
 *
 * Transitively immutable built-in `P.*` patterns (with no mutable children or
 * accessor getters) are cached in a `WeakMap` so repeated evaluations skip tree
 * traversal without risking stale results.
 */
export function getPatternCaptureSummary(pattern: unknown, skipCapturePrecheck = false): PatternCaptureSummary {
  if (!isObject(pattern)) return EMPTY_CAPTURE_SUMMARY
  if (isPattern(pattern)) {
    if (isLeafBuiltInPattern(pattern)) return EMPTY_CAPTURE_SUMMARY
    const cached = frozenSummaryCache.get(pattern)
    if (cached) return cached
  } else if (!skipCapturePrecheck && !hasAnyCaptureAt(pattern, 0, undefined)) {
    return EMPTY_CAPTURE_SUMMARY
  }

  const flags: ScanFlags = { hasSelect: false, hasCollect: false, immutable: true }
  const names = new Set<PropertyKey>()
  scanPatternSummary(pattern, names, flags, 0, undefined)
  const summary: PatternCaptureSummary =
    !flags.hasSelect && !flags.hasCollect
      ? EMPTY_CAPTURE_SUMMARY
      : { hasSelect: flags.hasSelect, hasCollect: flags.hasCollect, collectNames: [...names] }

  if (isPattern(pattern) && flags.immutable) {
    frozenSummaryCache.set(pattern, summary)
    deeplyImmutableCache.add(pattern)
  }
  return summary
}

/**
 * Reports whether a built-in `P.*` pattern is transitively immutable and safe
 * to cache across invocations.
 */
export function isDeeplyImmutableBuiltIn(pattern: BuiltInPattern): boolean {
  if (isLeafBuiltInPattern(pattern)) return true
  if (deeplyImmutableCache.has(pattern)) return true
  getPatternCaptureSummary(pattern)
  return deeplyImmutableCache.has(pattern)
}

export function isValidatedContainer(pattern: BuiltInPattern) {
  return validatedContainerCache.has(pattern)
}

export function markValidatedContainer(pattern: BuiltInPattern) {
  if (isDeeplyImmutableBuiltIn(pattern)) validatedContainerCache.add(pattern)
}

export function isValidatedRootPattern(pattern: unknown) {
  return isPattern(pattern) && validatedRootPatternCache.has(pattern)
}

export function markValidatedRootPattern(pattern: unknown) {
  if (isPattern(pattern) && isDeeplyImmutableBuiltIn(pattern)) validatedRootPatternCache.add(pattern)
}
