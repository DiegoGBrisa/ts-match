/**
 * Public error classes and preview formatting subpath (`@openwaggle/ts-match/errors`).
 *
 * Exports `NonExhaustiveMatchError`, `PatternMismatchError`, and `preview`.
 * Full guide: `node_modules/@openwaggle/ts-match/skills/ts-match/references/promises-and-errors.md`.
 *
 * @packageDocumentation
 */
import { preview } from './preview.js'

export { preview }

/**
 * Optional context attached to matching errors.
 *
 * Runtime matchers pass this metadata when they can identify which matcher,
 * property path, object key, or discriminant tag failed. Consumers can read the
 * copied fields on `NonExhaustiveMatchError` instead of parsing the message.
 *
 * @see https://github.com/OpenWaggle/ts-match#error-classes
 * @see https://github.com/OpenWaggle/ts-match/blob/main/docs/design.md#matchby-semantics
 */
export interface MatchErrorMetadata {
  readonly matcher?: 'match' | 'matchBy' | 'isMatching' | 'assertMatching'
  readonly key?: PropertyKey
  readonly path?: string
  readonly tag?: unknown
}

/**
 * Optional mismatch details attached to `PatternMismatchError`.
 */
export interface PatternMismatchMetadata {
  readonly mismatchPath?: string
  readonly reason?: string
}

const NON_EXHAUSTIVE_MATCH_ERROR_TOKEN: unique symbol = Symbol.for('@openwaggle/ts-match.NonExhaustiveMatchError')
const PATTERN_MISMATCH_ERROR_TOKEN: unique symbol = Symbol.for('@openwaggle/ts-match.PatternMismatchError')

function defineErrorBrand(error: Error, brand: symbol) {
  Object.defineProperty(error, brand, {
    configurable: false,
    enumerable: false,
    value: true,
    writable: false,
  })
}

function hasErrorBrand(value: unknown, brand: symbol) {
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null) return false
  try {
    return Reflect.get(value, brand) === true
  } catch {
    return false
  }
}

/**
 * Error thrown when an exhaustive matcher receives an unhandled value.
 *
 * `match(...).exhaustive()` and `matchBy(...).exhaustive()` use this error when
 * runtime data reaches a branch that TypeScript could not prove impossible. The
 * original value is attached as a non-enumerable `value` property, and the error
 * also exposes `valuePreview`, `matcher`, `path`, `key`, and `tag` for diagnostics.
 *
 * @param value - Runtime value that did not match any exhaustive branch.
 * @param metadata - Optional matcher/path/tag context for the failure.
 * @example
 * ```ts
 * try {
 *   match(value).with('ready', () => 'ok').exhaustive()
 * } catch (error) {
 *   if (error instanceof NonExhaustiveMatchError) console.error(error.valuePreview)
 * }
 * ```
 * @see https://github.com/OpenWaggle/ts-match#nonexhaustivematcherror
 * @see https://github.com/OpenWaggle/ts-match#missing-exhaustive-cases
 */
export class NonExhaustiveMatchError extends Error {
  readonly valuePreview: string
  readonly matcher: MatchErrorMetadata['matcher'] | undefined
  readonly key: PropertyKey | undefined
  readonly path: string | undefined
  readonly tag: unknown
  declare readonly value: unknown

  static [Symbol.hasInstance](value: unknown) {
    if (this !== NonExhaustiveMatchError) return super[Symbol.hasInstance](value)
    return hasErrorBrand(value, NON_EXHAUSTIVE_MATCH_ERROR_TOKEN)
  }

  constructor(value: unknown, metadata: MatchErrorMetadata = {}) {
    const valuePreview = preview(value)
    const detail =
      metadata.matcher === 'matchBy'
        ? `Non-exhaustive matchBy${metadata.path ? ` on path "${metadata.path}"` : ''}${metadata.key ? ` on key "${String(metadata.key)}"` : ''}${'tag' in metadata ? ` for tag ${preview(metadata.tag)}` : ''}.`
        : `Non-exhaustive match for value: ${valuePreview}.`

    super(detail)
    defineErrorBrand(this, NON_EXHAUSTIVE_MATCH_ERROR_TOKEN)
    this.name = 'NonExhaustiveMatchError'
    this.valuePreview = valuePreview
    this.matcher = metadata.matcher
    this.key = metadata.key
    this.path = metadata.path
    this.tag = metadata.tag
    Object.defineProperty(this, 'value', {
      value,
      enumerable: false,
      configurable: false,
      writable: false,
    })
  }
}

/**
 * Error thrown by `assertMatching` when a value fails its required pattern.
 *
 * The error message includes short previews of the value and pattern, plus the
 * most specific failing path and reason when available. The full value and
 * pattern are attached as non-enumerable properties so callers can inspect them
 * without polluting normal JSON serialization.
 *
 * @param pattern - Pattern that was required.
 * @param value - Runtime value that failed the pattern.
 * @param metadata - Optional mismatch path and human-readable failure reason.
 * @example
 * ```ts
 * assertMatching({ type: 'ready' }, value)
 * ```
 * @see https://github.com/OpenWaggle/ts-match#patternmismatcherror
 * @see https://github.com/OpenWaggle/ts-match#assertmatching
 */
export class PatternMismatchError extends Error {
  readonly valuePreview: string
  readonly patternPreview: string
  readonly mismatchPath: string | undefined
  readonly reason: string | undefined
  declare readonly value: unknown
  declare readonly pattern: unknown

  static [Symbol.hasInstance](value: unknown) {
    if (this !== PatternMismatchError) return super[Symbol.hasInstance](value)
    return hasErrorBrand(value, PATTERN_MISMATCH_ERROR_TOKEN)
  }

  constructor(pattern: unknown, value: unknown, metadata: PatternMismatchMetadata = {}) {
    const valuePreview = preview(value)
    const patternPreview = preview(pattern)
    const location = metadata.mismatchPath && metadata.reason ? ` at ${metadata.mismatchPath}: ${metadata.reason}` : ''
    super(`Value did not match pattern${location}. Value: ${valuePreview}. Pattern: ${patternPreview}.`)
    defineErrorBrand(this, PATTERN_MISMATCH_ERROR_TOKEN)
    this.name = 'PatternMismatchError'
    this.valuePreview = valuePreview
    this.patternPreview = patternPreview
    this.mismatchPath = metadata.mismatchPath
    this.reason = metadata.reason
    Object.defineProperty(this, 'value', {
      value,
      enumerable: false,
      configurable: false,
      writable: false,
    })
    Object.defineProperty(this, 'pattern', {
      value: pattern,
      enumerable: false,
      configurable: false,
      writable: false,
    })
  }
}
