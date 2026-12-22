import { evaluatePromiseExhaustive, evaluatePromiseOtherwise, safeResult } from '../promise/index.js'
import type { PropertyPath } from '../types/index.js'
import type { RuntimeTagCase } from './types.js'
import {
  appendCases,
  assertFunction,
  assertPredicate,
  evaluate,
  evaluateCaseMap,
  normalizeCaseInput,
  normalizeWithArgs,
} from './runtime.js'

export class PromiseMatchByBuilderImpl {
  constructor(
    private readonly input: unknown,
    private readonly path: PropertyPath,
    private readonly handled: readonly RuntimeTagCase[],
  ) {}

  with(...args: readonly unknown[]): unknown {
    const next = normalizeWithArgs(args, 'matchBy.promise(...).with(...)')
    return new PromiseMatchByBuilderImpl(this.input, this.path, appendCases(this.handled, [next]))
  }

  when(predicate: unknown, handler: unknown): unknown {
    assertPredicate(predicate, 'matchBy.promise(...).when(...) predicate')
    assertFunction(handler, 'matchBy.promise(...).when(...) handler')
    return new PromiseMatchByBuilderImpl(this.input, this.path, appendCases(this.handled, [{ predicate, handler }]))
  }

  returnType(): unknown {
    return this
  }

  cases(handlersOrEntries: unknown, ..._missing: readonly unknown[]): Promise<unknown> {
    return Promise.resolve(this.input).then((value) => {
      if (!Array.isArray(handlersOrEntries) && typeof handlersOrEntries !== 'function' && this.handled.length === 0) {
        return evaluateCaseMap(value, this.path, handlersOrEntries)
      }

      const cases = normalizeCaseInput(handlersOrEntries)
      return evaluate(value, this.path, appendCases(this.handled, cases), true, undefined)
    })
  }

  partial(handlersOrEntries: unknown, ..._diagnostic: readonly unknown[]): unknown {
    const cases = normalizeCaseInput(handlersOrEntries)
    return new PromiseMatchByBuilderImpl(this.input, this.path, appendCases(this.handled, cases))
  }

  safeOtherwise(handler: unknown): Promise<unknown> {
    return safeResult(() => this.otherwiseUnchecked(handler))
  }

  otherwise(handler: unknown): Promise<unknown> {
    return this.otherwiseUnchecked(handler)
  }

  private otherwiseUnchecked(handler: unknown): Promise<unknown> {
    return evaluatePromiseOtherwise(
      this.input,
      handler,
      assertFunction,
      'matchBy.promise(...).otherwise(...) handler',
      (value, fallback) => evaluate(value, this.path, this.handled, false, fallback),
    )
  }

  exhaustive(): Promise<unknown> {
    return evaluatePromiseExhaustive(this.input, (value) => evaluate(value, this.path, this.handled, true, undefined))
  }

  safeExhaustive(): Promise<unknown> {
    return safeResult(() => this.exhaustive())
  }
}
