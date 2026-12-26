/**
 * `@openwaggle/ts-match` — TypeScript-first pattern matching with zero runtime dependencies.
 *
 * Quick API guide:
 * - Discriminated unions: `matchBy(value, 'type').with('a', (v) => ...).exhaustive()`
 * - Hot-path / reusable matchers: `matchBy.handler<T>()('type')` or `match.handler<T>()`
 * - Structural / tuple / capture matching: `match(value).with({ k: P.select() }, (k) => ...).exhaustive()`
 * - Branch return-type checking: chain `.returnType<Output>()` after `match(...)` or `matchBy(...)`
 * - Promise-backed inputs: `match.promise(source)` / `matchBy.promise(source, path)` (+ `.safeExhaustive()`)
 * - Runtime validation: `isMatching(pattern)` / `assertMatching(pattern, value)`
 * - Optional ESLint v9+ flat-config rules: `import tsMatch from '@openwaggle/ts-match/eslint'`
 *
 * Full usage & agent guide: `node_modules/@openwaggle/ts-match/skills/ts-match/SKILL.md`
 * (or run `pnpm exec ts-match skill print` / `pnpm exec ts-match skill install`).
 *
 * @packageDocumentation
 */
export { assertMatching, isMatching } from './assertions/index.js'
export { NonExhaustiveMatchError, PatternMismatchError } from './errors/index.js'
export { group } from './group/index.js'
export { match } from './match/index.js'
export { matchBy } from './match-by/index.js'
export {
  P,
  pAny,
  pArray,
  pBigint,
  pBoolean,
  pCollect,
  pDate,
  pError,
  pExact,
  pExclude,
  pFalsy,
  pFinite,
  pInstanceOf,
  pInteger,
  pIntersection,
  pLiteral,
  pMap,
  pNan,
  pNonEmptyArray,
  pNonEmptyRecord,
  pNull,
  pNullish,
  pNumber,
  pOptional,
  pRecord,
  pRegex,
  pRegexp,
  pRest,
  pSelect,
  pSet,
  pString,
  pSymbol,
  pTemporal,
  pTemporalDuration,
  pTemporalInstant,
  pTemporalPlainDate,
  pTemporalPlainDateTime,
  pTemporalPlainMonthDay,
  pTemporalPlainTime,
  pTemporalPlainYearMonth,
  pTemporalZonedDateTime,
  pTruthy,
  pTuple,
  pUndefined,
  pUnion,
  pWhen,
  pWildcard,
} from './patterns/index.js'
export type {
  AbstractConstructor,
  AnonymousSelectPattern,
  ArrayPattern,
  CaseEntry,
  CasesEntry,
  CollectPattern,
  DatePattern,
  Discriminant,
  EntryMapPattern,
  ErrorPattern,
  ExactPattern,
  ExcludePattern,
  FalsyPattern,
  FinitePattern,
  GroupedCaseEntry,
  GroupEntry,
  GuardedValue,
  GuardPattern,
  HomogeneousMapPattern,
  InferPattern,
  InstanceOfPattern,
  IntegerPattern,
  IntersectionPattern,
  LiteralPattern,
  MapEntryPattern,
  MapPattern,
  MatchedValue,
  MatchByPath,
  MatchPromiseResult,
  NamedSelectPattern,
  NanPattern,
  NonEmptyArrayPattern,
  NonEmptyRecordPattern,
  NullishPattern,
  OptionalPattern,
  PatternKind,
  Primitive,
  PrimitivePattern,
  PropertyPath,
  RecordPattern,
  RegexPattern,
  RegexpPattern,
  RestPattern,
  SelectPattern,
  SetPattern,
  TemporalDurationValue,
  TemporalInstantValue,
  TemporalPattern,
  TemporalPatternKind,
  TemporalPlainDateTimeValue,
  TemporalPlainDateValue,
  TemporalPlainMonthDayValue,
  TemporalPlainTimeValue,
  TemporalPlainYearMonthValue,
  TemporalValue,
  TemporalZonedDateTimeValue,
  TruthyPattern,
  TuplePattern,
  UnionPattern,
  UnsetReturnType,
  WildcardPattern,
} from './types/index.js'
