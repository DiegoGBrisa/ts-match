import { PrScriptError } from './cli.js'

const PREVIEW_LENGTH = 300

/**
 * Narrows forge JSON with a guard built by `isMatching(pattern)` from `ts-match-stable`, the last
 * published release, so a branch that breaks the matcher cannot break the tools that ship its fix.
 * Extra fields are ignored: object patterns check only the keys they name.
 */
export function decode<TValue>(guard: (value: unknown) => value is TValue, value: unknown, label: string) {
  if (!guard(value)) {
    const preview = JSON.stringify(value)?.slice(0, PREVIEW_LENGTH) ?? 'undefined'
    throw new PrScriptError(`Unexpected ${label} shape: ${preview}`)
  }
  return value
}
