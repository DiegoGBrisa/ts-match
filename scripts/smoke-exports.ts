import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MATCH_BY_VALUE = 2

const root = await import('@openwaggle/ts-match')
const matchModule = await import('@openwaggle/ts-match/match')
const matchByModule = await import('@openwaggle/ts-match/match-by')
const patternsModule = await import('@openwaggle/ts-match/patterns')
const assertionsModule = await import('@openwaggle/ts-match/assertions')
const errorsModule = await import('@openwaggle/ts-match/errors')
const eslintModule = await import('@openwaggle/ts-match/eslint')
const groupModule = await import('@openwaggle/ts-match/group')

if (
  root
    .match('x')
    .with('x', () => 1)
    .exhaustive() !== 1
)
  throw new Error('root match export failed')
if (
  matchModule
    .match('x')
    .with('x', () => 1)
    .exhaustive() !== 1
)
  throw new Error('match subpath failed')
if (
  matchByModule.matchBy({ type: 'a' as const, value: MATCH_BY_VALUE }, 'type').cases({ a: (value) => value.value }) !==
  MATCH_BY_VALUE
) {
  throw new Error('match-by subpath failed')
}
if (!patternsModule.P.string) {
  throw new Error('patterns subpath failed')
}
if (!patternsModule.P.regex(/\d/)) {
  throw new Error('patterns regex helper export failed')
}
if (!patternsModule.P.map(patternsModule.P.string, patternsModule.P.number)) {
  throw new Error('patterns map helper export failed')
}
if (!patternsModule.pSet(patternsModule.pString)) {
  throw new Error('patterns set named helper export failed')
}
if (!root.pLiteral('ready')) {
  throw new Error('root literal named helper export failed')
}
if (!patternsModule.pTemporalInstant) {
  throw new Error('patterns temporal named helper export failed')
}
if (!assertionsModule.isMatching(patternsModule.P.string, 'x')) throw new Error('assertions subpath failed')
if (!assertionsModule.isMatching(root.pNullish, null)) throw new Error('root named helper export failed')
if (!(new errorsModule.NonExhaustiveMatchError('x') instanceof Error)) throw new Error('errors subpath failed')
if (eslintModule.default.meta.name !== '@openwaggle/ts-match/eslint') throw new Error('eslint subpath default failed')
if (eslintModule.meta.name !== '@openwaggle/ts-match/eslint') throw new Error('eslint subpath meta failed')
if (!eslintModule.configs.recommended.rules['ts-match/require-terminal']) {
  throw new Error('eslint recommended preset smoke failed')
}
if (!eslintModule.configs.strict.rules['ts-match/no-switch']) {
  throw new Error('eslint strict preset smoke failed')
}
if (groupModule.group('a', () => 1).tags[0] !== 'a') throw new Error('group subpath failed')
if (!patternsModule.P.intersection(patternsModule.P.string, patternsModule.P.regex(/^x/))) {
  throw new Error('patterns intersection helper export failed')
}
if (!root.pIntersection(root.pString)) throw new Error('root intersection named helper export failed')

const compiledMatch = root.match
  .handler<'a' | 'b'>()
  .with('a', () => 1)
  .with('b', () => MATCH_BY_VALUE)
  .exhaustive()
if (compiledMatch('b') !== MATCH_BY_VALUE) throw new Error('match.handler smoke failed')

const compiledMatchBy = matchByModule.matchBy
  .handler<{ type: 'a'; value: number }>()('type')
  .cases({ a: (value) => value.value })
if (compiledMatchBy({ type: 'a', value: MATCH_BY_VALUE }) !== MATCH_BY_VALUE) {
  throw new Error('matchBy.handler smoke failed')
}

for (const file of readdirSync('dist/types')) {
  if (!file.endsWith('.d.ts')) continue
  const dts = readFileSync(join('dist/types', file), 'utf8')
  if (dts.includes('declare global') || dts.includes('TsMatchTypes')) {
    throw new Error(`Published declaration dist/types/${file} must not pollute global namespace`)
  }
}

const publishedBarrels = [
  'dist/index.d.ts',
  'dist/assertions/index.d.ts',
  'dist/errors/index.d.ts',
  'dist/eslint/index.d.ts',
  'dist/group/index.d.ts',
  'dist/match/index.d.ts',
  'dist/match-by/index.d.ts',
  'dist/patterns/index.d.ts',
] as const

for (const dtsPath of publishedBarrels) {
  const dts = readFileSync(dtsPath, 'utf8')
  if (!dts.includes('skills/ts-match/')) {
    throw new Error(`${dtsPath} must include the skills/ts-match/ discovery pointer`)
  }
}

const eslintDts = readFileSync('dist/eslint/index.d.ts', 'utf8')
if (eslintDts.includes("from 'eslint'") || eslintDts.includes('from "eslint"')) {
  throw new Error('dist/eslint/index.d.ts must not depend on external eslint types')
}

console.log('package exports smoke ok')
