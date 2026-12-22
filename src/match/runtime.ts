import { NonExhaustiveMatchError } from '../errors/index.js'
import { evaluatePromiseExhaustive, evaluatePromiseOtherwise, safeResult } from '../promise/index.js'
import { attemptMatch, attemptSingleMatch } from '../runtime/index.js'
import type { SyncMatchHandlerBuilder } from './handler-builder.js'
import type { PromiseMatchBuilder } from './promise-builder.js'
import type { SyncMatchBuilder } from './sync-builder.js'

type UnknownHandler = (value: unknown) => unknown
type UnknownPredicate = (value: unknown) => boolean

type StoredMatchClause =
  | {
      readonly type: 'patterns'
      readonly patterns: readonly unknown[]
      readonly handler: UnknownHandler
    }
  | {
      readonly type: 'predicate'
      readonly predicate: UnknownPredicate
      readonly handler: UnknownHandler
    }

const MIN_WITH_ARGUMENTS = 2

/** Validates that an unknown runtime argument is callable before using it as a handler. */
function assertFunction(value: unknown, label: string): asserts value is UnknownHandler {
  if (typeof value !== 'function') throw new TypeError(`${label} must be a function.`)
}

/** Validates that an unknown runtime argument is callable before using it as a predicate. */
function assertPredicate(value: unknown, label: string): asserts value is UnknownPredicate {
  if (typeof value !== 'function') throw new TypeError(`${label} must be a function.`)
}

/** Splits a variadic `.with(...)` call into patterns and a trailing handler. */
function splitPatternsAndHandler(
  args: readonly unknown[],
  apiLabel: 'match(...).with(...)' | 'match.promise(...).with(...)' | 'match.handler().with(...)',
): {
  readonly patterns: readonly unknown[]
  readonly handler: UnknownHandler
} {
  if (args.length < MIN_WITH_ARGUMENTS) throw new TypeError(`${apiLabel} requires a pattern and handler.`)

  const handler = args[args.length - 1]
  assertFunction(handler, `${apiLabel} handler`)
  return { patterns: args.slice(0, -1), handler }
}

/** Normalizes promise handler execution so sync throws become rejections and thenables are awaited. */
function callPromiseHandler(handler: UnknownHandler, value: unknown): Promise<unknown> {
  try {
    return Promise.resolve(handler(value))
  } catch (error) {
    return Promise.reject(error)
  }
}

/** Evaluates stored clauses synchronously for compiled `match.handler()` functions. */
function evaluateSyncClauses(
  value: unknown,
  clauses: readonly StoredMatchClause[],
  exhaustive: boolean,
  fallback: UnknownHandler | undefined,
): unknown {
  for (let index = 0; index < clauses.length; index += 1) {
    const clause = clauses[index]
    if (!clause) continue
    if (clause.type === 'patterns') {
      const attempt =
        clause.patterns.length === 1
          ? attemptSingleMatch(value, clause.patterns[0])
          : attemptMatch(value, clause.patterns)
      if (attempt.matched) return clause.handler(attempt.payload)
      continue
    }

    if (clause.predicate(value)) return clause.handler(value)
  }

  if (!exhaustive && fallback) return fallback(value)
  throw new NonExhaustiveMatchError(value, { matcher: 'match' })
}

/** Evaluates stored promise-match clauses after the input value has been resolved. */
function evaluatePromiseClauses(
  value: unknown,
  clauses: readonly StoredMatchClause[],
  exhaustive: boolean,
  fallback: UnknownHandler | undefined,
): unknown {
  for (let index = 0; index < clauses.length; index += 1) {
    const clause = clauses[index]
    if (!clause) continue
    if (clause.type === 'patterns') {
      const attempt =
        clause.patterns.length === 1
          ? attemptSingleMatch(value, clause.patterns[0])
          : attemptMatch(value, clause.patterns)
      if (attempt.matched) return callPromiseHandler(clause.handler, attempt.payload)
      continue
    }

    if (clause.predicate(value)) return callPromiseHandler(clause.handler, value)
  }

  if (!exhaustive && fallback) return callPromiseHandler(fallback, value)
  throw new NonExhaustiveMatchError(value, { matcher: 'match' })
}

/** Runtime implementation for synchronous match chains. */
class SyncMatchBuilderImpl {
  constructor(
    private readonly value: unknown,
    private readonly matched: boolean,
    private readonly output: unknown,
  ) {}

  with(...args: readonly unknown[]): unknown {
    if (args.length < MIN_WITH_ARGUMENTS) throw new TypeError('match(...).with(...) requires a pattern and handler.')

    const handler = args[args.length - 1]
    assertFunction(handler, 'match(...).with(...) handler')
    if (this.matched) return this

    if (args.length === MIN_WITH_ARGUMENTS) {
      const attempt = attemptSingleMatch(this.value, args[0])
      if (!attempt.matched) return this
      return new SyncMatchBuilderImpl(this.value, true, handler(attempt.payload))
    }

    for (let index = 0; index < args.length - 1; index += 1) {
      const attempt = attemptSingleMatch(this.value, args[index])
      if (attempt.matched) return new SyncMatchBuilderImpl(this.value, true, handler(attempt.payload))
    }
    return this
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'match(...).when(...) predicate')
    assertFunction(handler, 'match(...).when(...) handler')
    if (this.matched || !predicate(this.value)) return this
    return new SyncMatchBuilderImpl(this.value, true, handler(this.value))
  }

  returnType(): unknown {
    return this
  }

  otherwise(handler: unknown): unknown {
    assertFunction(handler, 'match(...).otherwise(...) handler')
    if (this.matched) return this.output
    return handler(this.value)
  }

  exhaustive(): unknown {
    if (this.matched) return this.output
    throw new NonExhaustiveMatchError(this.value, { matcher: 'match' })
  }
}

/** Runtime implementation for reusable compiled `match.handler<T>()` matchers. */
class SyncMatchHandlerBuilderImpl {
  constructor(private readonly clauses: readonly StoredMatchClause[]) {}

  with(...args: readonly unknown[]): unknown {
    const { patterns, handler } = splitPatternsAndHandler(args, 'match.handler().with(...)')
    return new SyncMatchHandlerBuilderImpl([...this.clauses, { type: 'patterns', patterns, handler }])
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'match.handler().when(...) predicate')
    assertFunction(handler, 'match.handler().when(...) handler')
    return new SyncMatchHandlerBuilderImpl([...this.clauses, { type: 'predicate', predicate, handler }])
  }

  returnType(): unknown {
    return this
  }

  otherwise(handler: unknown): (value: unknown) => unknown {
    assertFunction(handler, 'match.handler().otherwise(...) handler')
    const compiled = this.clauses
    return (value: unknown) => evaluateSyncClauses(value, compiled, false, handler)
  }

  exhaustive(): (value: unknown) => unknown {
    const compiled = this.clauses
    return (value: unknown) => evaluateSyncClauses(value, compiled, true, undefined)
  }
}

/** Runtime implementation for promise-aware match chains. */
class PromiseMatchBuilderImpl {
  constructor(
    private readonly input: unknown,
    private readonly clauses: readonly StoredMatchClause[],
  ) {}

  with(...args: readonly unknown[]): unknown {
    const { patterns, handler } = splitPatternsAndHandler(args, 'match.promise(...).with(...)')
    return new PromiseMatchBuilderImpl(this.input, [...this.clauses, { type: 'patterns', patterns, handler }])
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'match.promise(...).when(...) predicate')
    assertFunction(handler, 'match.promise(...).when(...) handler')
    return new PromiseMatchBuilderImpl(this.input, [...this.clauses, { type: 'predicate', predicate, handler }])
  }

  returnType(): unknown {
    return this
  }

  otherwise(handler: unknown): Promise<unknown> {
    return this.otherwiseUnchecked(handler)
  }

  safeOtherwise(handler: unknown): Promise<unknown> {
    return safeResult(() => this.otherwiseUnchecked(handler))
  }

  private otherwiseUnchecked(handler: unknown): Promise<unknown> {
    return evaluatePromiseOtherwise(
      this.input,
      handler,
      assertFunction,
      'match.promise(...).otherwise(...) handler',
      (value, fallback) => evaluatePromiseClauses(value, this.clauses, false, fallback),
    )
  }

  exhaustive(): Promise<unknown> {
    return evaluatePromiseExhaustive(this.input, (value) =>
      evaluatePromiseClauses(value, this.clauses, true, undefined),
    )
  }

  safeExhaustive(): Promise<unknown> {
    return safeResult(() => this.exhaustive())
  }
}

export function createSyncMatchBuilder<const TValue>(value: TValue): SyncMatchBuilder<TValue, TValue, never>
export function createSyncMatchBuilder(value: unknown): unknown {
  return new SyncMatchBuilderImpl(value, false, undefined)
}

export function createSyncMatchHandlerBuilder<TValue>(): SyncMatchHandlerBuilder<TValue, TValue, never>
export function createSyncMatchHandlerBuilder(): unknown {
  return new SyncMatchHandlerBuilderImpl([])
}

export function createPromiseMatchBuilder<const TInput>(
  value: TInput,
): PromiseMatchBuilder<TInput, Awaited<TInput>, never>
export function createPromiseMatchBuilder(value: unknown): unknown {
  return new PromiseMatchBuilderImpl(value, [])
}
