import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MATCH_BY_VALUE = 2

const root = await import('@diegogbrisa/ts-match')
const matchModule = await import('@diegogbrisa/ts-match/match')
const matchByModule = await import('@diegogbrisa/ts-match/match-by')
const patternsModule = await import('@diegogbrisa/ts-match/patterns')
const assertionsModule = await import('@diegogbrisa/ts-match/assertions')
const errorsModule = await import('@diegogbrisa/ts-match/errors')
const groupModule = await import('@diegogbrisa/ts-match/group')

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

console.log('package exports smoke ok')
