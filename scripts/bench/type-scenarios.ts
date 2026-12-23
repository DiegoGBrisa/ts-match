/** Library a type scenario is written against. */
export type TypeLibrary = 'ts-match' | 'ts-pattern'

/** A compile error a scenario hits today on one compiler major, until the tracked fix lands. */
export interface KnownTypeFailure {
  readonly code: string
  readonly reason: string
}

/**
 * One consumer scenario under `benchmarks/types/<library>/<id>.ts`.
 *
 * Scenarios compile one at a time against the built `dist/*.d.ts` (through the
 * package self-reference) with `tsconfig.type-bench.json`.
 */
export interface TypeScenario {
  readonly id: string
  readonly title: string
  /** `true` when `benchmarks/types/ts-pattern/<id>.ts` holds the equivalent ts-pattern code. */
  readonly tsPattern: boolean
  /** The scenario must fail to compile, and the output must contain this text for each library. */
  readonly expectedError?: Readonly<Record<TypeLibrary, string>>
  /** ts-match errors expected on a compiler major (`"5"`, `"6"`, `"7"`); the check fails once they disappear. */
  readonly knownFailures?: Readonly<Record<string, KnownTypeFailure>>
}

const DEEP_INSTANTIATION_FAILURE: KnownTypeFailure = {
  code: 'TS2589',
  reason: 'match(...).with(...) x100 on a 100-variant union exceeds the instantiation depth limit on TypeScript 6',
}

export const TYPE_SCENARIOS: readonly TypeScenario[] = [
  { id: 'import-only', title: 'Import only (checks the declarations)', tsPattern: true },
  { id: 'match-exhaustive-5', title: '`match` exhaustive, 5 variants', tsPattern: true },
  { id: 'match-exhaustive-25', title: '`match` exhaustive, 25 variants', tsPattern: true },
  {
    id: 'match-exhaustive-100',
    title: '`match` exhaustive, 100 variants',
    tsPattern: true,
    knownFailures: { '5': DEEP_INSTANTIATION_FAILURE, '6': DEEP_INSTANTIATION_FAILURE },
  },
  {
    id: 'match-non-exhaustive',
    title: '`match` non-exhaustive error, 25 variants',
    tsPattern: true,
    expectedError: { 'ts-match': 'ts-match: match is not exhaustive', 'ts-pattern': 'NonExhaustiveError' },
  },
  { id: 'match-by-cases-25', title: '`matchBy` `.cases`, 25 tags', tsPattern: false },
  { id: 'match-by-nested-path', title: '`matchBy` nested path', tsPattern: true },
  { id: 'deep-object-pattern', title: 'Deep object patterns', tsPattern: true },
  { id: 'tuple-array-patterns', title: 'Tuple, rest and array patterns', tsPattern: true },
  { id: 'select-patterns', title: 'Named and anonymous `P.select`', tsPattern: true },
  { id: 'collect-patterns', title: '`P.collect` in arrays and maps', tsPattern: false },
  { id: 'union-intersection', title: '`P.union` and `P.intersection` chains', tsPattern: true },
  { id: 'promise-builders', title: '`match.promise` and `matchBy.promise`', tsPattern: false },
  { id: 'compiled-handlers', title: '`match.handler` and `matchBy.handler`', tsPattern: false },
  { id: 'is-matching-record', title: '`isMatching` on records and objects', tsPattern: true },
  { id: 'assert-matching-record', title: '`assertMatching` on a record config', tsPattern: false },
]

/** Path of a scenario file from the repository root. */
export function scenarioPath(library: TypeLibrary, id: string): string {
  return `benchmarks/types/${library}/${id}.ts`
}

/** Libraries a scenario is measured on. */
export function scenarioLibraries(scenario: TypeScenario): readonly TypeLibrary[] {
  return scenario.tsPattern ? ['ts-match', 'ts-pattern'] : ['ts-match']
}
