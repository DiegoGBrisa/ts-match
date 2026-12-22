import { NonExhaustiveMatchError } from '../errors/index.js'
import type { PropertyPath } from '../types/index.js'
import {
  assertFunction,
  assertPredicate,
  evaluateCaseMap,
  getPathValue,
  isDiscriminant,
  pathToString,
  resolveCaseInputHandler,
  resolveCaseMapHandler,
} from './runtime.js'

const MIN_WITH_ARGUMENTS = 2

export class SyncMatchByBuilderImpl<TValue, TPath extends PropertyPath, _TRemaining, _TOutput> {
  constructor(
    private readonly value: TValue,
    private readonly path: TPath,
    private readonly cachedTag: unknown = undefined,
    private readonly hasTag: boolean = false,
    private readonly matched: boolean = false,
    private readonly output: unknown = undefined,
  ) {}

  private resolveTag() {
    return this.hasTag ? this.cachedTag : getPathValue(this.value, this.path)
  }

  with(...args: readonly unknown[]): unknown {
    if (args.length < MIN_WITH_ARGUMENTS) {
      throw new TypeError('matchBy(...).with(...) requires at least one tag and a handler.')
    }

    const handler = args[args.length - 1]
    assertFunction(handler, 'matchBy(...).with(...) handler')

    if (args.length === MIN_WITH_ARGUMENTS) {
      const candidateTag = args[0]
      if (!isDiscriminant(candidateTag)) throw new TypeError('matchBy(...).with(...) tags must be discriminants.')
      if (this.matched) return this

      const tag = this.resolveTag()
      if (Object.is(tag, candidateTag)) {
        return new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(
          this.value,
          this.path,
          tag,
          true,
          true,
          handler(this.value),
        )
      }
      return this.hasTag
        ? this
        : new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(
            this.value,
            this.path,
            tag,
            true,
            false,
            undefined,
          )
    }

    for (let index = 0; index < args.length - 1; index += 1) {
      if (!isDiscriminant(args[index])) throw new TypeError('matchBy(...).with(...) tags must be discriminants.')
    }
    if (this.matched) return this

    const tag = this.resolveTag()
    for (let index = 0; index < args.length - 1; index += 1) {
      if (Object.is(args[index], tag)) {
        return new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(
          this.value,
          this.path,
          tag,
          true,
          true,
          handler(this.value),
        )
      }
    }
    return this.hasTag
      ? this
      : new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(this.value, this.path, tag, true, false, undefined)
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'matchBy(...).when(...) predicate')
    assertFunction(handler, 'matchBy(...).when(...) handler')
    if (this.matched || !predicate(this.value)) return this
    return new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(
      this.value,
      this.path,
      this.cachedTag,
      this.hasTag,
      true,
      handler(this.value),
    )
  }

  returnType(): unknown {
    return this
  }

  cases(handlersOrEntries: unknown, ..._missing: readonly unknown[]): unknown {
    if (!Array.isArray(handlersOrEntries) && typeof handlersOrEntries !== 'function' && !this.hasTag && !this.matched) {
      return evaluateCaseMap(this.value, this.path, handlersOrEntries)
    }

    if (this.matched) {
      resolveCaseInputHandler(handlersOrEntries, undefined)
      return this.output
    }

    const tag = this.resolveTag()
    const handler = resolveCaseInputHandler(handlersOrEntries, tag)
    if (handler) return handler(this.value)

    throw new NonExhaustiveMatchError(this.value, {
      matcher: 'matchBy',
      path: pathToString(this.path),
      tag,
    })
  }

  partial(handlersOrEntries: unknown, ..._diagnostic: readonly unknown[]): unknown {
    if (this.matched) {
      resolveCaseInputHandler(handlersOrEntries, undefined)
      return this
    }

    const tag = this.resolveTag()
    const handler =
      !Array.isArray(handlersOrEntries) && typeof handlersOrEntries !== 'function'
        ? resolveCaseMapHandler(handlersOrEntries, tag)
        : resolveCaseInputHandler(handlersOrEntries, tag)

    if (handler) {
      return new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(
        this.value,
        this.path,
        tag,
        true,
        true,
        handler(this.value),
      )
    }

    return this.hasTag
      ? this
      : new SyncMatchByBuilderImpl<TValue, TPath, unknown, unknown>(this.value, this.path, tag, true, false, undefined)
  }

  otherwise(handler: unknown): unknown {
    assertFunction(handler, 'matchBy(...).otherwise(...) handler')
    if (this.matched) return this.output
    return handler(this.value)
  }

  exhaustive(): unknown {
    if (this.matched) return this.output
    const tag = this.resolveTag()
    throw new NonExhaustiveMatchError(this.value, {
      matcher: 'matchBy',
      path: pathToString(this.path),
      tag,
    })
  }
}
