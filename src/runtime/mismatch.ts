import { preview } from '../errors/index.js'
import { PATTERN_TOKEN } from '../patterns/token.js'
import { ownEnumerableKeys } from '../shared/keys.js'
import type { BuiltInPattern } from '../types/index.js'
import {
  exactOptions,
  isObject,
  isPattern,
  isPlainRecord,
  NORMAL_OPTIONS,
  ownPatternKeys,
  readProperty,
  repeatedOptions,
  type IndexableObject,
  type MatchOptions,
} from './core.js'
import { keyMatches, type PatternMatcher } from './object-structures.js'

export interface MismatchDetail {
  readonly mismatchPath: string
  readonly reason: string
}

const IDENTIFIER_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/

function appendPropertyPath(basePath: string, key: PropertyKey) {
  if (typeof key === 'string' && IDENTIFIER_KEY.test(key)) return `${basePath}.${key}`
  return `${basePath}[${typeof key === 'symbol' ? String(key) : JSON.stringify(key)}]`
}

function appendIndexPath(basePath: string, index: number) {
  return `${basePath}[${String(index)}]`
}

function defaultMismatch(path: string, pattern: unknown, value: unknown): MismatchDetail {
  return {
    mismatchPath: path,
    reason: `expected ${preview(pattern)}, received ${preview(value)}`,
  }
}

function describeObjectMismatch(
  matcher: PatternMatcher,
  value: unknown,
  pattern: IndexableObject,
  path: string,
  options: MatchOptions,
): MismatchDetail {
  if (!isObject(value)) return defaultMismatch(path, pattern, value)

  const keys = ownPatternKeys(pattern)
  for (const key of keys) {
    const propertyPattern = readProperty(pattern, key)
    const keyPath = appendPropertyPath(path, key)
    if (isPattern(propertyPattern) && propertyPattern[PATTERN_TOKEN] === 'optional') {
      if (!(key in value)) continue
      const propValue = readProperty(value, key)
      if (propValue === undefined) continue
      const nested = findMismatch(matcher, propValue, propertyPattern.pattern, keyPath, options)
      if (nested) return nested
      continue
    }

    if (!(key in value)) {
      return { mismatchPath: keyPath, reason: `missing required property (expected ${preview(propertyPattern)})` }
    }
    const nested = findMismatch(matcher, readProperty(value, key), propertyPattern, keyPath, options)
    if (nested) return nested
  }

  if (options.exact) {
    const allowed = new Set(keys)
    for (const valueKey of ownEnumerableKeys(value)) {
      if (!allowed.has(valueKey)) {
        return {
          mismatchPath: appendPropertyPath(path, valueKey),
          reason: 'unexpected extra property in P.exact(...) pattern',
        }
      }
    }
  }

  return defaultMismatch(path, pattern, value)
}

function describeTupleMismatch(
  matcher: PatternMatcher,
  value: unknown,
  items: readonly unknown[],
  path: string,
  options: MatchOptions,
): MismatchDetail {
  if (!Array.isArray(value)) return { mismatchPath: path, reason: `expected tuple array, received ${preview(value)}` }

  for (let index = 0; index < items.length; index += 1) {
    const itemPattern = items[index]
    if (isPattern(itemPattern) && itemPattern[PATTERN_TOKEN] === 'rest') {
      for (let restIndex = index; restIndex < value.length; restIndex += 1) {
        const nested = findMismatch(
          matcher,
          value[restIndex],
          itemPattern.item,
          appendIndexPath(path, restIndex),
          options,
        )
        if (nested) return nested
      }
      return defaultMismatch(path, items, value)
    }
    if (index >= value.length) {
      return {
        mismatchPath: appendIndexPath(path, index),
        reason: `missing tuple element (expected ${preview(itemPattern)})`,
      }
    }
    const nested = findMismatch(matcher, value[index], itemPattern, appendIndexPath(path, index), options)
    if (nested) return nested
  }

  return {
    mismatchPath: path,
    reason: `expected tuple of length ${String(items.length)}, received length ${String(value.length)}`,
  }
}

function describeArrayMismatch(
  matcher: PatternMatcher,
  value: unknown,
  itemPattern: unknown,
  requireNonEmpty: boolean,
  path: string,
  options: MatchOptions,
): MismatchDetail {
  if (!Array.isArray(value)) return { mismatchPath: path, reason: `expected array, received ${preview(value)}` }
  if (requireNonEmpty && value.length === 0) {
    return { mismatchPath: path, reason: 'expected non-empty array, received []' }
  }
  const itemOptions = repeatedOptions(options)
  for (let index = 0; index < value.length; index += 1) {
    const nested = findMismatch(matcher, value[index], itemPattern, appendIndexPath(path, index), itemOptions)
    if (nested) return nested
  }
  return defaultMismatch(path, itemPattern, value)
}

function describeRecordMismatch(
  matcher: PatternMatcher,
  value: unknown,
  keyPattern: unknown,
  valuePattern: unknown,
  requireNonEmpty: boolean,
  path: string,
  options: MatchOptions,
): MismatchDetail {
  if (!isPlainRecord(value)) return { mismatchPath: path, reason: `expected plain record, received ${preview(value)}` }
  const keys = ownEnumerableKeys(value)
  if (requireNonEmpty && keys.length === 0) {
    return { mismatchPath: path, reason: 'expected non-empty record, received {}' }
  }
  const entryOptions = repeatedOptions(options)
  for (const key of keys) {
    const keyPath = appendPropertyPath(path, key)
    if (!keyMatches(matcher, key, keyPattern, undefined, entryOptions)) {
      return { mismatchPath: keyPath, reason: `record key did not match ${preview(keyPattern)}` }
    }
    const nested = findMismatch(matcher, readProperty(value, key), valuePattern, keyPath, entryOptions)
    if (nested) return nested
  }
  return defaultMismatch(path, valuePattern, value)
}

function describeMapOrSetMismatch(
  value: unknown,
  pattern: BuiltInPattern,
  path: string,
  options: MatchOptions,
): MismatchDetail | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'map') {
    if (!(value instanceof Map)) return { mismatchPath: path, reason: `expected Map, received ${preview(value)}` }
    if (options.exact && pattern.mode === 'entries' && value.size > pattern.entries.length) {
      return {
        mismatchPath: path,
        reason: `unexpected extra Map entries in P.exact(...) pattern (expected ${String(pattern.entries.length)}, received ${String(value.size)})`,
      }
    }
    return defaultMismatch(path, pattern, value)
  }
  if (kind === 'set') {
    if (!(value instanceof Set)) return { mismatchPath: path, reason: `expected Set, received ${preview(value)}` }
    if (options.exact && pattern.mode === 'values' && value.size > pattern.values.length) {
      return {
        mismatchPath: path,
        reason: `unexpected extra Set values in P.exact(...) pattern (expected ${String(pattern.values.length)}, received ${String(value.size)})`,
      }
    }
    return defaultMismatch(path, pattern, value)
  }
  return undefined
}

function describeContainerMismatch(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  path: string,
  options: MatchOptions,
): MismatchDetail | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'array') return describeArrayMismatch(matcher, value, pattern.item, false, path, options)
  if (kind === 'non-empty-array') return describeArrayMismatch(matcher, value, pattern.item, true, path, options)
  if (kind === 'tuple') return describeTupleMismatch(matcher, value, pattern.items, path, options)
  if (kind === 'record') return describeRecordMismatch(matcher, value, pattern.key, pattern.value, false, path, options)
  if (kind === 'non-empty-record') {
    return describeRecordMismatch(matcher, value, pattern.key, pattern.value, true, path, options)
  }
  return describeMapOrSetMismatch(value, pattern, path, options)
}

function describeBuiltInMismatch(
  matcher: PatternMatcher,
  value: unknown,
  pattern: BuiltInPattern,
  path: string,
  options: MatchOptions,
): MismatchDetail {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'exact') {
    const inner = describeMismatchAt(matcher, value, pattern.pattern, path, exactOptions(options))
    if (inner.mismatchPath === path && inner.reason === defaultMismatch(path, pattern.pattern, value).reason) {
      return defaultMismatch(path, pattern, value)
    }
    return inner
  }
  if (kind === 'optional') {
    return value === undefined
      ? defaultMismatch(path, pattern, value)
      : describeMismatchAt(matcher, value, pattern.pattern, path, options)
  }
  if (kind === 'select' || kind === 'collect') return describeMismatchAt(matcher, value, pattern.pattern, path, options)
  const container = describeContainerMismatch(matcher, value, pattern, path, options)
  if (container) return container
  if (kind === 'intersection') {
    for (const member of pattern.patterns) {
      const nested = findMismatch(matcher, value, member, path, options)
      if (nested) return nested
    }
  }
  return defaultMismatch(path, pattern, value)
}

function describeMismatchAt(
  matcher: PatternMatcher,
  value: unknown,
  pattern: unknown,
  path: string,
  options: MatchOptions,
): MismatchDetail {
  if (isPattern(pattern)) return describeBuiltInMismatch(matcher, value, pattern, path, options)
  if (Array.isArray(pattern)) return describeTupleMismatch(matcher, value, pattern, path, options)
  if (isObject(pattern) && typeof pattern !== 'function') {
    return describeObjectMismatch(matcher, value, pattern, path, options)
  }
  return defaultMismatch(path, pattern, value)
}

function findMismatch(
  matcher: PatternMatcher,
  value: unknown,
  pattern: unknown,
  path: string,
  options: MatchOptions,
): MismatchDetail | undefined {
  if (matcher(value, pattern, undefined, options)) return undefined
  return describeMismatchAt(matcher, value, pattern, path, options)
}

/**
 * Lazily computes the deepest path and human-readable reason for a failed match.
 *
 * Called only after `assertMatching(...)` has already failed so the happy path
 * pays zero diagnostic overhead.
 */
export function describePatternMismatchWithMatcher(
  matcher: PatternMatcher,
  pattern: unknown,
  value: unknown,
): MismatchDetail {
  return describeMismatchAt(matcher, value, pattern, '$', NORMAL_OPTIONS)
}
