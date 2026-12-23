import { PATTERN_TOKEN } from '../patterns/token.js'
import { ownEnumerableKeys } from '../shared/keys.js'
import type { BuiltInPattern } from '../types/index.js'

const MAX_PREVIEW_LENGTH = 500
const MAX_PREVIEW_DEPTH = 6
const MAX_COLLECTION_ITEMS = 20
const MAX_PREVIEW_NODES = 200
const UNPRINTABLE_VALUE_PREVIEW = '[Unserializable value]'

type NestedFormatter = (child: unknown) => string

interface PreviewBudget {
  remainingNodes: number
}

function safeString(value: unknown) {
  try {
    return String(value)
  } catch {
    return UNPRINTABLE_VALUE_PREVIEW
  }
}

function isObjectRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === 'object' && value !== null
}

function isBuiltInPattern(value: unknown): value is BuiltInPattern {
  return isObjectRecord(value) && PATTERN_TOKEN in value
}

function formatKey(key: PropertyKey) {
  return typeof key === 'symbol' ? String(key) : JSON.stringify(key)
}

function formatSimpleLeafPattern(kind: BuiltInPattern[typeof PATTERN_TOKEN]): string | undefined {
  if (kind === 'wildcard') return 'P._'
  if (kind === 'nan') return 'P.nan'
  if (kind === 'finite') return 'P.finite'
  if (kind === 'integer') return 'P.integer'
  if (kind === 'date') return 'P.date'
  if (kind === 'error') return 'P.error'
  if (kind === 'regexp') return 'P.regexp'
  if (kind === 'nullish') return 'P.nullish'
  if (kind === 'falsy') return 'P.falsy'
  if (kind === 'truthy') return 'P.truthy'
  return undefined
}

function formatLeafPattern(pattern: BuiltInPattern): string | undefined {
  const kind = pattern[PATTERN_TOKEN]
  const simple = formatSimpleLeafPattern(kind)
  if (simple !== undefined) return simple
  if (kind === 'primitive') return `P.${pattern.primitive}`
  if (kind === 'regex') return `P.regex(${String(pattern.regex)})`
  if (kind === 'temporal') return pattern.temporal === 'any' ? 'P.temporal' : `P.temporal${pattern.temporal}`
  if (kind === 'when') return `P.when(${pattern.predicate.name || '[Function]'})`
  if (kind === 'instance-of') return `P.instanceOf(${pattern.constructor.name || 'Function'})`
  return undefined
}

function formatUnaryOrListPattern(pattern: BuiltInPattern, nested: NestedFormatter): string | undefined {
  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'literal') return `P.literal(${nested(pattern.literal)})`
  if (kind === 'union') return `P.union(${pattern.patterns.map(nested).join(', ')})`
  if (kind === 'intersection') return `P.intersection(${pattern.patterns.map(nested).join(', ')})`
  if (kind === 'exclude') return `P.exclude(${nested(pattern.pattern)})`
  if (kind === 'optional') return `P.optional(${nested(pattern.pattern)})`
  if (kind === 'array') return `P.array(${nested(pattern.item)})`
  if (kind === 'non-empty-array') return `P.nonEmptyArray(${nested(pattern.item)})`
  if (kind === 'tuple') return `P.tuple([${pattern.items.map(nested).join(', ')}])`
  if (kind === 'rest') return `P.rest(${nested(pattern.item)})`
  if (kind === 'exact') return `P.exact(${nested(pattern.pattern)})`
  return undefined
}

function formatCompoundPattern(pattern: BuiltInPattern, nested: NestedFormatter) {
  const unaryOrList = formatUnaryOrListPattern(pattern, nested)
  if (unaryOrList !== undefined) return unaryOrList

  const kind = pattern[PATTERN_TOKEN]
  if (kind === 'select') {
    return pattern.name === undefined
      ? 'P.select()'
      : `P.select(${formatKey(pattern.name)}, ${nested(pattern.pattern)})`
  }
  if (kind === 'collect') return `P.collect(${formatKey(pattern.name)}, ${nested(pattern.pattern)})`
  if (kind === 'record') return `P.record(${nested(pattern.key)}, ${nested(pattern.value)})`
  if (kind === 'non-empty-record') return `P.nonEmptyRecord(${nested(pattern.key)}, ${nested(pattern.value)})`
  if (kind === 'map') {
    if (pattern.mode === 'homogeneous') return `P.map(${nested(pattern.key)}, ${nested(pattern.value)})`
    const clauses = pattern.entries.map(([k, v]) => `[${nested(k)}, ${nested(v)}]`)
    return `P.map(${clauses.join(', ')})`
  }
  if (kind === 'set') return `P.set(${pattern.values.map(nested).join(', ')})`
  return 'P._'
}

function formatMapObject(value: Map<unknown, unknown>, nested: NestedFormatter, budget: PreviewBudget) {
  const parts: string[] = []
  let count = 0
  for (const [k, v] of value) {
    if (count >= MAX_COLLECTION_ITEMS || budget.remainingNodes <= 0) {
      parts.push('…')
      break
    }
    parts.push(`${nested(k)} => ${nested(v)}`)
    count += 1
  }
  return `Map(${String(value.size)}) {${parts.length > 0 ? ` ${parts.join(', ')} ` : ''}}`
}

function formatSetObject(value: Set<unknown>, nested: NestedFormatter, budget: PreviewBudget) {
  const parts: string[] = []
  let count = 0
  for (const item of value) {
    if (count >= MAX_COLLECTION_ITEMS || budget.remainingNodes <= 0) {
      parts.push('…')
      break
    }
    parts.push(nested(item))
    count += 1
  }
  return `Set(${String(value.size)}) {${parts.length > 0 ? ` ${parts.join(', ')} ` : ''}}`
}

function formatBuiltInObject(value: object, nested: NestedFormatter, budget: PreviewBudget): string | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Date(Invalid Date)' : `Date(${value.toISOString()})`
  }
  if (value instanceof RegExp) return String(value)
  if (value instanceof Error) return `${value.name || 'Error'}(${JSON.stringify(value.message)})`
  if (value instanceof Map) return formatMapObject(value, nested, budget)
  if (value instanceof Set) return formatSetObject(value, nested, budget)
  return undefined
}

function formatArray(value: readonly unknown[], nested: NestedFormatter, budget: PreviewBudget) {
  const limit = Math.min(value.length, MAX_COLLECTION_ITEMS)
  const parts: string[] = []
  let truncated = value.length > MAX_COLLECTION_ITEMS
  for (let index = 0; index < limit; index += 1) {
    if (budget.remainingNodes <= 0) {
      truncated = true
      break
    }
    parts.push(nested(value[index]))
  }
  if (truncated) parts.push('…')
  return `[${parts.join(', ')}]`
}

function formatPlainObject(value: Record<PropertyKey, unknown>, nested: NestedFormatter, budget: PreviewBudget) {
  let toJson: unknown
  try {
    toJson = value['toJSON']
  } catch {
    return UNPRINTABLE_VALUE_PREVIEW
  }
  if (typeof toJson === 'function') {
    try {
      const converted: unknown = toJson.call(value)
      if (converted !== value) return nested(converted)
    } catch {
      return UNPRINTABLE_VALUE_PREVIEW
    }
  }

  const keys = ownEnumerableKeys(value)
  const limit = Math.min(keys.length, MAX_COLLECTION_ITEMS)
  const parts: string[] = []
  let truncated = keys.length > MAX_COLLECTION_ITEMS
  for (let index = 0; index < limit; index += 1) {
    if (budget.remainingNodes <= 0) {
      truncated = true
      break
    }
    const key = keys[index]
    if (key === undefined) continue
    let formattedValue: string
    try {
      formattedValue = nested(value[key])
    } catch {
      formattedValue = UNPRINTABLE_VALUE_PREVIEW
    }
    parts.push(`${formatKey(key)}: ${formattedValue}`)
  }
  if (truncated) parts.push('…')
  return `{${parts.length > 0 ? ` ${parts.join(', ')} ` : ''}}`
}

function formatPrimitive(value: unknown): string | undefined {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN'
    if (Object.is(value, -0)) return '-0'
    return String(value)
  }
  if (typeof value === 'bigint') return `${String(value)}n`
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'symbol') return String(value)
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`
  return undefined
}

function formatValue(value: unknown, ancestors: Set<object>, depth: number, budget: PreviewBudget): string {
  if (budget.remainingNodes <= 0) return '…'
  budget.remainingNodes -= 1

  const primitive = formatPrimitive(value)
  if (primitive !== undefined) return primitive
  if (!isObjectRecord(value)) return safeString(value)
  if (ancestors.has(value)) return '[Circular]'
  if (depth >= MAX_PREVIEW_DEPTH) return Array.isArray(value) ? '[Array]' : '[Object]'

  const nested: NestedFormatter = (child) => {
    try {
      return formatValue(child, ancestors, depth + 1, budget)
    } catch {
      return UNPRINTABLE_VALUE_PREVIEW
    }
  }
  ancestors.add(value)
  try {
    if (isBuiltInPattern(value)) {
      return formatLeafPattern(value) ?? formatCompoundPattern(value, nested)
    }
    const builtIn = formatBuiltInObject(value, nested, budget)
    if (builtIn !== undefined) return builtIn
    if (Array.isArray(value)) return formatArray(value, nested, budget)
    return formatPlainObject(value, nested, budget)
  } finally {
    ancestors.delete(value)
  }
}

/**
 * Formats an unknown runtime value or `P.*` pattern for readable error messages.
 *
 * Handles `P.*` helpers, `Map`, `Set`, `Date` (including `Invalid Date`),
 * `RegExp`, `Error`, `bigint`, `symbol`, `NaN`/`Infinity`/`-0`, `undefined`,
 * functions, and true circular references without throwing or mislabeling
 * shared non-circular references.
 *
 * @param value - Unknown value or pattern to include in an error message.
 * @returns A stable string preview capped to the internal preview length.
 * @see https://github.com/DiegoGBrisa/ts-match#error-classes
 */
export function preview(value: unknown): string {
  try {
    const text = formatValue(value, new Set<object>(), 0, { remainingNodes: MAX_PREVIEW_NODES })
    return text.length > MAX_PREVIEW_LENGTH ? `${text.slice(0, MAX_PREVIEW_LENGTH)}…` : text
  } catch {
    return safeString(value)
  }
}
