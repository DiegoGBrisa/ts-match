export const PAIR_ARITY = 2

// `Object.freeze` itself, typed to keep the pattern's type (not `Readonly<T>`), so bundles carry no wrapper function.
export const freezePattern: <TPattern extends object>(pattern: TPattern) => TPattern = Object.freeze
