import { NonExhaustiveMatchError } from '../errors/index.js'
import { GROUP_TOKEN } from '../group/token.js'
import type { Discriminant, GroupEntry, PropertyPath } from '../types/index.js'
import type { CaseInputBuilder, IndexableObject, RuntimeTagCase, UnknownHandler } from './types.js'

const PAIR_ARITY = 2
const MIN_WITH_ARGUMENTS = 2
const MAX_DOT_PATH_CACHE_SIZE = 512
const CALLBACK_GROUP_TOKEN = Symbol('ts-match.callback-group')

const validatedCaseMaps = new WeakSet<IndexableObject>()
const dotPathSegmentCache = new Map<string, readonly string[]>()

export function assertFunction(value: unknown, label: string): asserts value is UnknownHandler {
  if (typeof value !== 'function') throw new TypeError(`${label} must be a function.`)
}

export function assertPredicate(value: unknown, label: string): asserts value is (value: unknown) => boolean {
  if (typeof value !== 'function') throw new TypeError(`${label} must be a function.`)
}

function isCaseInputBuilder(value: unknown): value is CaseInputBuilder {
  return typeof value === 'function'
}

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

function isObjectLike(value: unknown): value is IndexableObject {
  return (typeof value === 'object' || typeof value === 'function') && value !== null
}

export function appendCases(
  cases: readonly RuntimeTagCase[],
  next: readonly RuntimeTagCase[],
): readonly RuntimeTagCase[] {
  return [...cases, ...next]
}

export function isDiscriminant(value: unknown): value is Discriminant {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'symbol' ||
    typeof value === 'boolean' ||
    value === null ||
    value === undefined
  )
}

function isDiscriminantArray(value: unknown): value is readonly Discriminant[] {
  if (!Array.isArray(value)) return false
  for (let index = 0; index < value.length; index += 1) {
    if (!isDiscriminant(value[index])) return false
  }
  return true
}

export function normalizeWithArgs(
  args: readonly unknown[],
  apiLabel: 'matchBy(...).with(...)' | 'matchBy.promise(...).with(...)' | 'matchBy.handler(...).with(...)',
): RuntimeTagCase {
  if (args.length < MIN_WITH_ARGUMENTS) throw new TypeError(`${apiLabel} requires at least one tag and a handler.`)

  const handler = args[args.length - 1]
  assertFunction(handler, `${apiLabel} handler`)

  const tags = args.slice(0, -1)
  if (!isDiscriminantArray(tags)) throw new TypeError(`${apiLabel} tags must be discriminants.`)

  return { tags, handler }
}

export function pathToString(path: PropertyPath) {
  return typeof path === 'string' ? path : path.map(String).join('.')
}

function getCachedDotSegments(path: string): readonly string[] {
  const cached = dotPathSegmentCache.get(path)
  if (cached) return cached

  const segments = path.split('.')
  if (dotPathSegmentCache.size >= MAX_DOT_PATH_CACHE_SIZE) dotPathSegmentCache.clear()
  dotPathSegmentCache.set(path, segments)
  return segments
}

export function getPathValue(value: unknown, path: PropertyPath): unknown {
  if (typeof path === 'string') {
    if (path.indexOf('.') === -1) {
      if (!isObjectLike(value) || !(path in value)) return undefined
      return value[path]
    }
    const segments = getCachedDotSegments(path)
    let current: unknown = value
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index]
      if (segment === undefined || !isObjectLike(current) || !(segment in current)) return undefined
      current = current[segment]
      if (current === undefined) return undefined
    }
    return current
  }

  let current: unknown = value
  for (let index = 0; index < path.length; index += 1) {
    const segment = path[index]
    if (segment === undefined || !isObjectLike(current) || !(segment in current)) return undefined
    current = current[segment]
    if (current === undefined) return undefined
  }
  return current
}

function mapKeyForTag(tag: unknown): PropertyKey | undefined {
  if (typeof tag === 'symbol') return tag
  if (typeof tag === 'string' || typeof tag === 'number' || typeof tag === 'boolean') {
    return String(tag)
  }
  return undefined
}

function isHandlerFunction(value: unknown): value is UnknownHandler {
  return typeof value === 'function'
}

function readValidatedOwnHandler(value: IndexableObject, key: PropertyKey): UnknownHandler | undefined {
  if (!Object.prototype.hasOwnProperty.call(value, key)) return undefined
  if (!Object.prototype.propertyIsEnumerable.call(value, key)) return undefined
  const handler = value[key]
  if (!isHandlerFunction(handler)) throw new TypeError(`matchBy case "${String(key)}" must be a function.`)
  return handler
}

function hasAccessorDescriptor(target: object, key: PropertyKey) {
  const descriptor = Object.getOwnPropertyDescriptor(target, key)
  return descriptor?.get !== undefined || descriptor?.set !== undefined
}

function validateAndMatchCaseMap(value: IndexableObject, key: PropertyKey | undefined): UnknownHandler | undefined {
  let matchedHandler: UnknownHandler | undefined
  let cacheable = Object.isFrozen(value)

  for (const candidateKey in value) {
    if (!Object.prototype.hasOwnProperty.call(value, candidateKey)) continue
    if (cacheable && hasAccessorDescriptor(value, candidateKey)) cacheable = false
    const handler = value[candidateKey]
    if (!isHandlerFunction(handler)) {
      throw new TypeError(`matchBy case "${candidateKey}" must be a function.`)
    }
    if (candidateKey === key) matchedHandler = handler
  }

  const symbolKeys = Object.getOwnPropertySymbols(value)
  for (let index = 0; index < symbolKeys.length; index += 1) {
    const symbolKey = symbolKeys[index]
    if (symbolKey === undefined || !Object.prototype.propertyIsEnumerable.call(value, symbolKey)) continue
    if (cacheable && hasAccessorDescriptor(value, symbolKey)) cacheable = false
    const handler = value[symbolKey]
    if (!isHandlerFunction(handler)) {
      throw new TypeError(`matchBy case "${String(symbolKey)}" must be a function.`)
    }
    if (symbolKey === key) matchedHandler = handler
  }

  if (cacheable) validatedCaseMaps.add(value)
  return matchedHandler
}

export function resolveCaseMapHandler(value: unknown, tag: unknown): UnknownHandler | undefined {
  if (!isObjectLike(value)) {
    throw new TypeError('matchBy(...).cases(...) expected an object map or entry array.')
  }

  const key = mapKeyForTag(tag)
  if (validatedCaseMaps.has(value)) {
    return key === undefined ? undefined : readValidatedOwnHandler(value, key)
  }

  return validateAndMatchCaseMap(value, key)
}

export function evaluateCaseMap<TPath extends PropertyPath>(value: unknown, path: TPath, handlers: unknown): unknown {
  if (!isObjectLike(handlers)) {
    throw new TypeError('matchBy(...).cases(...) expected an object map or entry array.')
  }

  const tag = getPathValue(value, path)
  const handler = resolveCaseMapHandler(handlers, tag)
  if (handler) return handler(value)

  throw new NonExhaustiveMatchError(value, {
    matcher: 'matchBy',
    path: pathToString(path),
    tag,
  })
}

interface ValidatedCallbackGroupEntry extends GroupEntry<readonly Discriminant[], UnknownHandler> {
  readonly [CALLBACK_GROUP_TOKEN]: true
}

function isCallbackGroupEntry(value: unknown): value is ValidatedCallbackGroupEntry {
  return isObjectLike(value) && CALLBACK_GROUP_TOKEN in value
}

function normalizeGroupArgs(args: readonly unknown[]): {
  readonly tags: readonly Discriminant[]
  readonly handler: UnknownHandler
} {
  if (args.length < MIN_WITH_ARGUMENTS) {
    const last = args[args.length - 1]
    assertFunction(last, 'group(...) handler')
    throw new TypeError('group(...) requires at least one tag.')
  }

  const handler = args[args.length - 1]
  assertFunction(handler, 'group(...) handler')

  if (args.length === PAIR_ARITY && Array.isArray(args[0])) {
    const first: readonly unknown[] = args[0]
    if (first.length === 0) throw new TypeError('group(...) requires at least one tag.')
    if (!isDiscriminantArray(first)) throw new TypeError('group(...) tags must be discriminants.')
    return { tags: [...first], handler }
  }

  const tags: Discriminant[] = []
  for (let index = 0; index < args.length - 1; index += 1) {
    const tag = args[index]
    if (!isDiscriminant(tag)) throw new TypeError('group(...) tags must be discriminants.')
    tags.push(tag)
  }
  return { tags, handler }
}

function buildCallbackGroupEntry(...args: readonly unknown[]): GroupEntry<readonly Discriminant[], unknown> {
  const normalized = normalizeGroupArgs(args)
  const entry: ValidatedCallbackGroupEntry = {
    [GROUP_TOKEN]: true,
    [CALLBACK_GROUP_TOKEN]: true,
    tags: normalized.tags,
    handler: normalized.handler,
  }
  return entry
}

function validateAndReadEntry(entry: unknown): RuntimeTagCase {
  if (isCallbackGroupEntry(entry)) return entry

  if (isObjectLike(entry) && GROUP_TOKEN in entry) {
    const tags = entry['tags']
    const handler = entry['handler']
    if (!Array.isArray(tags)) throw new TypeError('matchBy group(...) entry tags must be an array.')
    if (tags.length === 0) throw new TypeError('group(...) requires at least one tag.')
    assertFunction(handler, 'group(...) handler')
    if (!isDiscriminantArray(tags)) throw new TypeError('group(...) tags must be discriminants.')
    return { tags, handler }
  }

  if (!isUnknownArray(entry) || entry.length !== PAIR_ARITY) {
    throw new TypeError('matchBy grouped cases must be [tag, handler] or [[tags], handler] entries.')
  }

  const normalized = normalizeGroupArgs([entry[0], entry[1]])
  return { tags: normalized.tags, handler: normalized.handler }
}

function tagsMatch(tags: readonly unknown[], tag: unknown) {
  for (let index = 0; index < tags.length; index += 1) {
    if (Object.is(tags[index], tag)) return true
  }
  return false
}

function findEntryHandler(entries: readonly unknown[], tag: unknown) {
  let matched: UnknownHandler | undefined
  for (let index = 0; index < entries.length; index += 1) {
    const normalized = validateAndReadEntry(entries[index])
    if (matched === undefined && normalized.tags && normalized.handler && tagsMatch(normalized.tags, tag)) {
      matched = normalized.handler
    }
  }
  return matched
}

export function resolveCaseInputHandler(handlersOrEntries: unknown, tag: unknown): UnknownHandler | undefined {
  if (isCaseInputBuilder(handlersOrEntries)) {
    const entries: unknown = handlersOrEntries(buildCallbackGroupEntry)
    if (!isUnknownArray(entries)) throw new TypeError('matchBy cases builder must return an array of grouped cases.')
    return findEntryHandler(entries, tag)
  }

  if (isUnknownArray(handlersOrEntries)) return findEntryHandler(handlersOrEntries, tag)

  return resolveCaseMapHandler(handlersOrEntries, tag)
}

export function normalizeCaseInput(handlersOrEntries: unknown): readonly RuntimeTagCase[] {
  if (isCaseInputBuilder(handlersOrEntries)) {
    const entries: unknown = handlersOrEntries(buildCallbackGroupEntry)
    if (!isUnknownArray(entries)) throw new TypeError('matchBy cases builder must return an array of grouped cases.')
    return entries.map(validateAndReadEntry)
  }

  if (isUnknownArray(handlersOrEntries)) return handlersOrEntries.map(validateAndReadEntry)

  if (!isObjectLike(handlersOrEntries)) {
    throw new TypeError('matchBy(...).cases(...) expected an object map or entry array.')
  }
  if (!validatedCaseMaps.has(handlersOrEntries)) validateAndMatchCaseMap(handlersOrEntries, undefined)
  return [{ map: handlersOrEntries }]
}

export function evaluate<TPath extends PropertyPath>(
  value: unknown,
  path: TPath,
  cases: readonly RuntimeTagCase[],
  exhaustive: boolean,
  fallback: UnknownHandler | undefined,
): unknown {
  let hasTag = false
  let tag: unknown
  const readTag = () => {
    if (!hasTag) {
      tag = getPathValue(value, path)
      hasTag = true
    }
    return tag
  }

  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index]
    if (!item) continue
    if (item.predicate && item.handler) {
      if (item.predicate(value)) return item.handler(value)
      continue
    }
    if (item.tags && item.handler && tagsMatch(item.tags, readTag())) return item.handler(value)
    if (item.map) {
      const handler = resolveCaseMapHandler(item.map, readTag())
      if (handler) return handler(value)
    }
  }

  if (!exhaustive && fallback) {
    readTag()
    return fallback(value)
  }

  throw new NonExhaustiveMatchError(value, {
    matcher: 'matchBy',
    path: pathToString(path),
    tag: readTag(),
  })
}
