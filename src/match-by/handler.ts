import { NonExhaustiveMatchError } from '../errors/index.js'
import type { PropertyPath } from '../types/index.js'
import type { IndexableObject, RuntimeTagCase, UnknownHandler } from './types.js'
import {
  appendCases,
  assertFunction,
  assertPredicate,
  evaluate,
  getPathValue,
  normalizeCaseInput,
  normalizeWithArgs,
  pathToString,
} from './runtime.js'

function isObjectLike(value: unknown): value is IndexableObject {
  return (typeof value === 'object' || typeof value === 'function') && value !== null
}

function isHandlerFunction(value: unknown): value is UnknownHandler {
  return typeof value === 'function'
}

function snapshotCaseMapTable(caseMap: IndexableObject): Map<PropertyKey, UnknownHandler> {
  const table = new Map<PropertyKey, UnknownHandler>()
  for (const key in caseMap) {
    if (!Object.prototype.hasOwnProperty.call(caseMap, key)) continue
    const handler = caseMap[key]
    if (!isHandlerFunction(handler)) {
      throw new TypeError(`matchBy case "${key}" must be a function.`)
    }
    table.set(key, handler)
  }
  const symbolKeys = Object.getOwnPropertySymbols(caseMap)
  for (let index = 0; index < symbolKeys.length; index += 1) {
    const symbolKey = symbolKeys[index]
    if (symbolKey === undefined || !Object.prototype.propertyIsEnumerable.call(caseMap, symbolKey)) continue
    const handler = caseMap[symbolKey]
    if (!isHandlerFunction(handler)) {
      throw new TypeError(`matchBy case "${String(symbolKey)}" must be a function.`)
    }
    table.set(symbolKey, handler)
  }
  return table
}

function freezeCaseMapTable(table: Map<PropertyKey, UnknownHandler>): IndexableObject {
  const snapshot: Record<PropertyKey, UnknownHandler> = {}
  for (const [key, handler] of table) {
    Object.defineProperty(snapshot, key, {
      configurable: true,
      enumerable: true,
      value: handler,
      writable: false,
    })
  }
  return Object.freeze(snapshot)
}

function isPlainCaseMapInput(value: unknown): value is IndexableObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function snapshotPath(path: PropertyPath): PropertyPath {
  return typeof path === 'string' ? path : [...path]
}

function snapshotNormalizedCases(cases: readonly RuntimeTagCase[]): readonly RuntimeTagCase[] {
  return cases.map((item) => {
    if (item.map) return { map: freezeCaseMapTable(snapshotCaseMapTable(item.map)) }
    if (item.tags) return { ...item, tags: [...item.tags] }
    return item
  })
}

function hasObjectMapOrPredicate(cases: readonly RuntimeTagCase[]) {
  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index]
    if (item && (item.map !== undefined || item.predicate !== undefined)) return true
  }
  return false
}

function buildDirectTagLookup(cases: readonly RuntimeTagCase[]): Map<unknown, UnknownHandler> | undefined {
  if (hasObjectMapOrPredicate(cases)) return undefined

  const table = new Map<unknown, UnknownHandler>()
  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index]
    if (!item?.tags || !item.handler) continue
    for (let tagIndex = 0; tagIndex < item.tags.length; tagIndex += 1) {
      const tag = item.tags[tagIndex]
      if (tag === 0) return undefined
      if (!table.has(tag)) table.set(tag, item.handler)
    }
  }
  return table
}

function compileDirectKeyHandler(
  key: string,
  table: Map<unknown, UnknownHandler>,
  exhaustive: boolean,
  fallback: UnknownHandler | undefined,
) {
  return (value: unknown) => {
    const tag = isObjectLike(value) && key in value ? value[key] : undefined
    const handler = table.get(tag)
    if (handler !== undefined) return handler(value)
    if (!exhaustive && fallback) return fallback(value)
    throw new NonExhaustiveMatchError(value, { matcher: 'matchBy', path: key, tag })
  }
}

function compilePathHandler(
  path: PropertyPath,
  cases: readonly RuntimeTagCase[],
  exhaustive: boolean,
  fallback: UnknownHandler | undefined,
) {
  const table = buildDirectTagLookup(cases)
  if (table && typeof path === 'string' && path.indexOf('.') === -1) {
    return compileDirectKeyHandler(path, table, exhaustive, fallback)
  }

  if (table) {
    const formattedPath = pathToString(path)
    return (value: unknown) => {
      const tag = getPathValue(value, path)
      const handler = table.get(tag)
      if (handler !== undefined) return handler(value)
      if (!exhaustive && fallback) return fallback(value)
      throw new NonExhaustiveMatchError(value, { matcher: 'matchBy', path: formattedPath, tag })
    }
  }

  return (value: unknown) => evaluate(value, path, cases, exhaustive, fallback)
}

function compileSingleObjectMapHandler(path: PropertyPath, table: Map<PropertyKey, UnknownHandler>) {
  const formattedPath = pathToString(path)
  const isDirectKey = typeof path === 'string' && path.indexOf('.') === -1

  return (value: unknown) => {
    const tag = isDirectKey
      ? isObjectLike(value) && path in value
        ? value[path]
        : undefined
      : getPathValue(value, path)
    const key =
      typeof tag === 'symbol'
        ? tag
        : typeof tag === 'string' || typeof tag === 'number' || typeof tag === 'boolean'
          ? String(tag)
          : undefined
    if (key !== undefined) {
      const handler = table.get(key)
      if (handler !== undefined) return handler(value)
    }
    throw new NonExhaustiveMatchError(value, { matcher: 'matchBy', path: formattedPath, tag })
  }
}

export class SyncMatchByHandlerBuilderImpl {
  private readonly path: PropertyPath

  constructor(
    path: PropertyPath,
    private readonly handled: readonly RuntimeTagCase[],
  ) {
    this.path = snapshotPath(path)
  }

  with(...args: readonly unknown[]): unknown {
    const next = normalizeWithArgs(args, 'matchBy.handler(...).with(...)')
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, [next]))
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'matchBy.handler(...).when(...) predicate')
    assertFunction(handler, 'matchBy.handler(...).when(...) handler')
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, [{ predicate, handler }]))
  }

  returnType(): unknown {
    return this
  }

  cases(handlersOrEntries: unknown): (value: unknown) => unknown {
    if (isPlainCaseMapInput(handlersOrEntries)) {
      const table = snapshotCaseMapTable(handlersOrEntries)
      if (this.handled.length === 0) return compileSingleObjectMapHandler(this.path, table)
      return compilePathHandler(
        this.path,
        appendCases(this.handled, [{ map: freezeCaseMapTable(table) }]),
        true,
        undefined,
      )
    }
    const normalized = snapshotNormalizedCases(normalizeCaseInput(handlersOrEntries))
    return compilePathHandler(this.path, appendCases(this.handled, normalized), true, undefined)
  }

  partial(handlersOrEntries: unknown): unknown {
    if (isPlainCaseMapInput(handlersOrEntries)) {
      const snapshot = freezeCaseMapTable(snapshotCaseMapTable(handlersOrEntries))
      return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, [{ map: snapshot }]))
    }
    const normalized = snapshotNormalizedCases(normalizeCaseInput(handlersOrEntries))
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, normalized))
  }

  otherwise(handler: unknown): (value: unknown) => unknown {
    assertFunction(handler, 'matchBy.handler(...).otherwise(...) handler')
    return compilePathHandler(this.path, this.handled, false, handler)
  }

  exhaustive(): (value: unknown) => unknown {
    return compilePathHandler(this.path, this.handled, true, undefined)
  }
}
