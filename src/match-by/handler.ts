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

function compileSingleObjectMapHandler(path: PropertyPath, caseMap: Record<PropertyKey, unknown>) {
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
    if (key !== undefined && Object.prototype.hasOwnProperty.call(caseMap, key)) {
      const handler = caseMap[key]
      if (isHandlerFunction(handler)) return handler(value)
    }
    throw new NonExhaustiveMatchError(value, { matcher: 'matchBy', path: formattedPath, tag })
  }
}

export class SyncMatchByHandlerBuilderImpl {
  constructor(
    private readonly path: PropertyPath,
    private readonly handled: readonly RuntimeTagCase[],
  ) {}

  with(...args: readonly unknown[]): unknown {
    const next = normalizeWithArgs(args, 'matchBy(...).with(...)')
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, [next]))
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'matchBy(...).when(...) predicate')
    assertFunction(handler, 'matchBy(...).when(...) handler')
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, [{ predicate, handler }]))
  }

  returnType(): unknown {
    return this
  }

  cases(handlersOrEntries: unknown): (value: unknown) => unknown {
    const normalized = normalizeCaseInput(handlersOrEntries)
    if (this.handled.length === 0 && normalized.length === 1) {
      const only = normalized[0]
      if (only?.map) return compileSingleObjectMapHandler(this.path, only.map)
    }
    return compilePathHandler(this.path, appendCases(this.handled, normalized), true, undefined)
  }

  partial(handlersOrEntries: unknown): unknown {
    const normalized = normalizeCaseInput(handlersOrEntries)
    return new SyncMatchByHandlerBuilderImpl(this.path, appendCases(this.handled, normalized))
  }

  otherwise(handler: unknown): (value: unknown) => unknown {
    assertFunction(handler, 'matchBy(...).otherwise(...) handler')
    return compilePathHandler(this.path, this.handled, false, handler)
  }

  exhaustive(): (value: unknown) => unknown {
    return compilePathHandler(this.path, this.handled, true, undefined)
  }
}
