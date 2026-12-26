import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const packFiles = readdirSync('.pack').filter((file) => file.endsWith('.tgz'))
if (packFiles.length !== 1) throw new Error(`Expected exactly one tarball in .pack, found ${packFiles.length}.`)

const tarball = join(process.cwd(), '.pack', packFiles[0] ?? '')
const repoTypeScriptManifest: unknown = JSON.parse(
  readFileSync(join(process.cwd(), 'node_modules/typescript/package.json'), 'utf8'),
)
const REPO_TYPESCRIPT = `typescript@${typeof repoTypeScriptManifest === 'object' && repoTypeScriptManifest !== null && 'version' in repoTypeScriptManifest ? String(repoTypeScriptManifest.version) : 'latest'}`
const esmDirectory = mkdtempSync(join(tmpdir(), 'ts-match-pack-smoke-esm-'))
const scriptDirectory = mkdtempSync(join(tmpdir(), 'ts-match-pack-smoke-script-'))

try {
  writeFileSync(join(esmDirectory, 'package.json'), '{"type":"module","private":true}\n')
  execFileSync('npm', ['install', '--no-audit', '--no-fund', tarball], { cwd: esmDirectory, stdio: 'pipe' })

  execFileSync(
    'node',
    [
      '--input-type=module',
      '--eval',
      `
import { createRequire } from 'node:module'

const require = createRequire(process.cwd() + '/smoke.cjs')
const root = await import('@openwaggle/ts-match')
const matchModule = await import('@openwaggle/ts-match/match')
const matchByModule = await import('@openwaggle/ts-match/match-by')
const patternsModule = await import('@openwaggle/ts-match/patterns')
const assertionsModule = await import('@openwaggle/ts-match/assertions')
const errorsModule = await import('@openwaggle/ts-match/errors')
const eslintModule = await import('@openwaggle/ts-match/eslint')
const groupModule = await import('@openwaggle/ts-match/group')
const cjsRoot = require('@openwaggle/ts-match')
const cjsGroupModule = require('@openwaggle/ts-match/group')
if (root.match('x').with('x', () => 1).exhaustive() !== 1) throw new Error('root failed')
if (matchModule.match('x').with('x', () => 2).exhaustive() !== 2) throw new Error('match failed')
if (matchByModule.matchBy({ type: 'a', value: 3 }, 'type').cases({ a: (value) => value.value }) !== 3) throw new Error('match-by failed')
if (!patternsModule.P.string) throw new Error('patterns failed')
if (!assertionsModule.isMatching(patternsModule.P.string, 'x')) throw new Error('assertions failed')
if (!(new errorsModule.NonExhaustiveMatchError('x') instanceof Error)) throw new Error('errors failed')
if (eslintModule.default.meta.name !== '@openwaggle/ts-match/eslint') throw new Error('eslint subpath failed')
if (groupModule.group('a', () => 1).tags[0] !== 'a') throw new Error('group failed')
if (root.match('x').with(cjsRoot.P.string, () => 'matched').exhaustive() !== 'matched') {
  throw new Error('mixed esm match with commonjs pattern failed')
}
if (cjsRoot.match('x').with(patternsModule.P.string, () => 'matched').exhaustive() !== 'matched') {
  throw new Error('mixed commonjs match with esm pattern failed')
}
if (matchByModule.matchBy({ type: 'a', value: 4 }, 'type').cases([cjsGroupModule.group('a', (value) => value.value)]) !== 4) {
  throw new Error('mixed esm matchBy with commonjs group failed')
}
if (cjsRoot.matchBy({ type: 'a', value: 5 }, 'type').cases([groupModule.group('a', (value) => value.value)]) !== 5) {
  throw new Error('mixed commonjs matchBy with esm group failed')
}
const esmNonExhaustiveError = new root.NonExhaustiveMatchError('esm')
const cjsNonExhaustiveError = new cjsRoot.NonExhaustiveMatchError('commonjs')
if (!(esmNonExhaustiveError instanceof cjsRoot.NonExhaustiveMatchError)) {
  throw new Error('esm non-exhaustive error must satisfy commonjs instanceof')
}
if (!(cjsNonExhaustiveError instanceof root.NonExhaustiveMatchError)) {
  throw new Error('commonjs non-exhaustive error must satisfy esm instanceof')
}
const esmPatternMismatchError = new root.PatternMismatchError(root.P.string, 1)
const cjsPatternMismatchError = new cjsRoot.PatternMismatchError(cjsRoot.P.string, 1)
if (!(esmPatternMismatchError instanceof cjsRoot.PatternMismatchError)) {
  throw new Error('esm pattern mismatch error must satisfy commonjs instanceof')
}
if (!(cjsPatternMismatchError instanceof root.PatternMismatchError)) {
  throw new Error('commonjs pattern mismatch error must satisfy esm instanceof')
}
class SpecializedNonExhaustiveMatchError extends root.NonExhaustiveMatchError {}
if (esmNonExhaustiveError instanceof SpecializedNonExhaustiveMatchError) {
  throw new Error('base errors must not satisfy subclass instanceof')
}
console.log('tarball exports smoke ok')
`,
    ],
    { cwd: esmDirectory, stdio: 'inherit' },
  )

  writeFileSync(join(scriptDirectory, 'package.json'), '{"private":true}\n')
  writeFileSync(
    join(scriptDirectory, 'tsconfig.json'),
    `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "skipLibCheck": false
  },
  "include": ["script.ts"]
}
`,
  )
  writeFileSync(
    join(scriptDirectory, 'script.ts'),
    `
import { assertMatching, group, isMatching, matchBy, NonExhaustiveMatchError, P } from '@openwaggle/ts-match'
import { assertMatching as assertMatchingSubpath } from '@openwaggle/ts-match/assertions'
import { NonExhaustiveMatchError as NonExhaustiveMatchErrorSubpath } from '@openwaggle/ts-match/errors'
import tsMatchEslint from '@openwaggle/ts-match/eslint'
import { group as groupSubpath } from '@openwaggle/ts-match/group'
import { match } from '@openwaggle/ts-match/match'
import { matchBy as matchBySubpath } from '@openwaggle/ts-match/match-by'
import { P as patternsSubpath } from '@openwaggle/ts-match/patterns'

const result = matchBy({ type: 'a' as const, value: 1 }, 'type')
  .with('a', (value) => value.value)
  .exhaustive()
const label = match('ready')
  .with(P.string, (value) => value)
  .exhaustive()
const subpathResult = matchBySubpath({ type: 'b' as const, value: 2 }, 'type').cases({ b: (value) => value.value })

if (result !== 1) throw new Error('tsx script root export failed')
if (label !== 'ready') throw new Error('tsx script subpath export failed')
if (subpathResult !== 2) throw new Error('tsx script match-by subpath failed')
if (!isMatching(patternsSubpath.string, 'x')) throw new Error('tsx script patterns/assertions failed')
assertMatching(patternsSubpath.string, 'x')
assertMatchingSubpath(patternsSubpath.string, 'x')
if (!(new NonExhaustiveMatchError('x') instanceof NonExhaustiveMatchErrorSubpath)) {
  throw new Error('tsx script errors subpath failed')
}
if (tsMatchEslint.meta.name !== '@openwaggle/ts-match/eslint') {
  throw new Error('tsx script eslint subpath failed')
}
if (group('a', () => 1).tags[0] !== groupSubpath('a', () => 1).tags[0]) {
  throw new Error('tsx script group subpath failed')
}
console.log('tarball tsx script smoke ok')
`.trimStart(),
  )
  execFileSync('npm', ['install', '--no-audit', '--no-fund', tarball, 'tsx', REPO_TYPESCRIPT], {
    cwd: scriptDirectory,
    stdio: 'pipe',
  })
  execFileSync(
    'node',
    [
      '--eval',
      `
const root = require('@openwaggle/ts-match')
const assertionsModule = require('@openwaggle/ts-match/assertions')
const errorsModule = require('@openwaggle/ts-match/errors')
const eslintModule = require('@openwaggle/ts-match/eslint')
const groupModule = require('@openwaggle/ts-match/group')
const { match } = require('@openwaggle/ts-match/match')
const matchByModule = require('@openwaggle/ts-match/match-by')
const patternsModule = require('@openwaggle/ts-match/patterns')

if (root.matchBy({ type: 'a', value: 1 }, 'type').cases({ a: (value) => value.value }) !== 1) {
  throw new Error('commonjs root export failed')
}
if (match('ready').with('ready', () => 'ok').exhaustive() !== 'ok') {
  throw new Error('commonjs match subpath failed')
}
if (matchByModule.matchBy({ type: 'b', value: 2 }, 'type').cases({ b: (value) => value.value }) !== 2) {
  throw new Error('commonjs match-by subpath failed')
}
if (!assertionsModule.isMatching(patternsModule.P.string, 'x')) {
  throw new Error('commonjs assertions/patterns subpath failed')
}
if (!(new errorsModule.NonExhaustiveMatchError('x') instanceof Error)) {
  throw new Error('commonjs errors subpath failed')
}
if (eslintModule.tsMatchEslintPlugin.meta.name !== '@openwaggle/ts-match/eslint') {
  throw new Error('commonjs eslint subpath failed')
}
if (eslintModule.meta.name !== '@openwaggle/ts-match/eslint') {
  throw new Error('commonjs eslint top-level meta failed')
}
if (!eslintModule.configs.recommended.rules['ts-match/require-terminal']) {
  throw new Error('commonjs eslint top-level configs failed')
}
const resolvedSkill = require.resolve('@openwaggle/ts-match/SKILL.md')
if (!resolvedSkill.replaceAll('\\\\', '/').endsWith('skills/ts-match/SKILL.md')) {
  throw new Error('commonjs SKILL.md export resolve failed')
}
if (groupModule.group('a', () => 1).tags[0] !== 'a') {
  throw new Error('commonjs group subpath failed')
}
console.log('tarball commonjs smoke ok')
`,
    ],
    { cwd: scriptDirectory, stdio: 'inherit' },
  )
  execFileSync('node', ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json', '--noEmit'], {
    cwd: scriptDirectory,
    stdio: 'inherit',
  })
  // A consumer that exports ts-match results must emit declarations: each inferred type has to be
  // nameable through the package's exports, or tsc reports TS2883 / TS2527 (issue #55).
  // Root imports, then subpath imports only: tsc must find the root exports through `exports` either way.
  const declarationFixtures = ['declaration-emit', 'declaration-emit-subpaths']
  for (const fixture of declarationFixtures) {
    copyFileSync(
      join(process.cwd(), `type-tests/public-api/${fixture}.typecheck.ts`),
      join(scriptDirectory, `${fixture}.mts`),
    )
  }
  writeFileSync(
    join(scriptDirectory, 'tsconfig.declarations.json'),
    `{
  "extends": "./tsconfig.json",
  "compilerOptions": { "declaration": true, "emitDeclarationOnly": true, "outDir": "declarations", "rootDir": "." },
  "include": ${JSON.stringify(declarationFixtures.map((fixture) => `${fixture}.mts`))}
}
`,
  )
  execFileSync('node', ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.declarations.json'], {
    cwd: scriptDirectory,
    stdio: 'inherit',
  })
  for (const fixture of declarationFixtures) {
    if (!readFileSync(join(scriptDirectory, 'declarations', `${fixture}.d.mts`), 'utf8').includes('GuardedValue')) {
      throw new Error(`tarball declaration emit did not name GuardedValue in ${fixture}.d.mts`)
    }
  }
  console.log('tarball declaration emit smoke ok')
  execFileSync('npm', ['exec', '--no', '--', 'tsx', 'script.ts'], { cwd: scriptDirectory, stdio: 'inherit' })
  const skillPathOutput = execFileSync('npm', ['exec', '--no', '--', 'ts-match', 'skill', 'path'], {
    cwd: scriptDirectory,
    encoding: 'utf8',
  }).trim()
  if (!skillPathOutput.replaceAll('\\', '/').endsWith('skills/ts-match/SKILL.md')) {
    throw new Error(`tarball cli skill path failed: ${skillPathOutput}`)
  }
  const skillPrintOutput = execFileSync('npm', ['exec', '--no', '--', 'ts-match', 'skill', 'print'], {
    cwd: scriptDirectory,
    encoding: 'utf8',
  })
  if (!skillPrintOutput.includes('# ts-match usage skill')) {
    throw new Error('tarball cli skill print failed')
  }
  execFileSync('npm', ['exec', '--no', '--', 'ts-match', 'skill', 'install'], {
    cwd: scriptDirectory,
    stdio: 'pipe',
  })
  if (
    !existsSync(join(scriptDirectory, '.agents', 'skills', 'ts-match', 'SKILL.md')) ||
    !existsSync(join(scriptDirectory, '.agents', 'skills', 'ts-match', 'references', 'patterns.md'))
  ) {
    throw new Error('tarball cli skill install did not copy SKILL.md and references')
  }
  console.log('tarball cli smoke ok')
} finally {
  rmSync(esmDirectory, { recursive: true, force: true })
  rmSync(scriptDirectory, { recursive: true, force: true })
}
