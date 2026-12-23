import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatFinding } from '../findings.js'
import type { GeneratorRun } from '../generated-files.js'
import { noCheatingFindings } from '../run.js'

let root = ''

function git(...args: string[]) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
}

function write(file: string, text: string) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}

const CURRENT: GeneratorRun = { available: true, current: () => true }
const STALE: GeneratorRun = { available: true, current: () => false }

async function findings(base: string, generator = CURRENT) {
  return (await noCheatingFindings(root, base, generator)).map(formatFinding)
}

const TEST = "import { it } from 'vitest'\nit('works', () => {})\n"
const TYPE_TEST = '// @ts-expect-error - a number is not a string\nconst bad: string = 1\n'
const TSCONFIG = '{ "compilerOptions": { "strict": true, "skipLibCheck": false }, "include": ["src", "type-tests"] }\n'
const ESLINT_CONFIG = "export default [\n  {\n    rules: {\n      'no-console': 'error',\n    },\n  },\n]\n"

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'no-cheating-'))
  git('init', '-q')
  git('config', 'user.email', 'check@example.com')
  git('config', 'user.name', 'Check')
  write('tsconfig.json', TSCONFIG)
  write('src/a.ts', 'export const a = 1\n')
  write('src/__tests__/a.test.ts', TEST)
  write('src/__tests__/flows.test.ts', TEST)
  write('type-tests/a.typecheck.ts', TYPE_TEST)
  write('eslint.config.mjs', ESLINT_CONFIG)
  write('benchmarks/type-budgets.json', '{ "7": { "match": 100 } }\n')
  write('benchmarks/runtime-exceptions.json', '["tuple pattern"]\n')
  write('README.md', '# Readme\n')
  write('vitest.config.ts', 'const COVERAGE_HIGH_WATERMARK = 85\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('no-cheating', () => {
  it('passes a clean tree and a stricter tsconfig', async () => {
    expect(await findings('HEAD')).toEqual([])
    write('tsconfig.json', TSCONFIG.replace('"strict": true', '"strict": true, "noUncheckedIndexedAccess": true'))
    expect(await findings('HEAD')).toEqual([])
  })

  it('reports each way of checking less, committed or not, against the base', async () => {
    const base = git('rev-parse', 'HEAD')
    write('src/a.ts', 'export const a = 1 as any\n// eslint-disable-next-line no-console\n// @ts-expect-error\n')
    write(
      'tsconfig.json',
      TSCONFIG.replace('"skipLibCheck": false', '"skipLibCheck": true').replace(', "type-tests"', ''),
    )
    write('eslint.config.mjs', ESLINT_CONFIG.replace("'no-console': 'error'", "'no-console': 'off'"))
    git('commit', '-qam', 'loosen')
    write('benchmarks/type-budgets.json', '{ "7": { "match": 120 } }\n')
    write('benchmarks/runtime-exceptions.json', '["tuple pattern", "object pattern"]\n')
    write('vitest.config.ts', 'const COVERAGE_HIGH_WATERMARK = 80\n')
    write('src/__tests__/a.test.ts', TEST.replace("it('works'", "it.only('works'"))
    write('type-tests/a.typecheck.ts', 'const bad: string = 1\n')
    rmSync(path.join(root, 'src/__tests__/flows.test.ts'))
    expect((await findings(base)).sort()).toEqual([
      'benchmarks/runtime-exceptions.json:1 [no-cheating/only-shrinks] ts-pattern runtime exceptions only shrink; new ["object pattern"]; fix the code instead',
      'benchmarks/type-budgets.json:1 [no-cheating/budget] type budget 7.match moved from 100 to 120; get under it instead',
      'eslint.config.mjs:4 [no-cheating/lint-config] rule turned off or down to a warning with no comment saying why; fix the code, or add the reason above the entry',
      'src/__tests__/a.test.ts:2 [no-cheating/test] new only on a test; run it and fix what fails',
      'src/__tests__/flows.test.ts:1 [no-cheating/test] test file deleted without the code it covers; restore it',
      'src/a.ts:1 [no-cheating/cast] new `as any` cast; type the value instead',
      'src/a.ts:2 [no-cheating/suppression] new eslint-disable-next-line comment; fix the code or the shared config instead',
      'src/a.ts:3 [no-cheating/suppression] new @ts-expect-error comment; fix the code or the shared config instead',
      'tsconfig.json:1 [no-cheating/tsconfig] skipLibCheck turned on; a tsconfig change may only check more',
      'tsconfig.json:1 [no-cheating/tsconfig] type-tests/a.typecheck.ts is no longer type-checked by any tsconfig; a tsconfig change may only check more',
      'type-tests/a.typecheck.ts:1 [no-cheating/negative-assertion] 1 @ts-expect-error assertion(s) removed while the fixture still exists; keep the assertion, or move it',
      'vitest.config.ts:1 [no-cheating/budget] coverage threshold COVERAGE_HIGH_WATERMARK moved from 85 to 80; get under it instead',
    ])
  })

  it('passes a moved test, a moved assertion, a shrunk list and a lowered budget', async () => {
    git('mv', 'src/__tests__/flows.test.ts', 'src/__tests__/flow.test.ts')
    write('type-tests/a.typecheck.ts', 'export {}\n')
    write('type-tests/b.typecheck.ts', TYPE_TEST)
    write('benchmarks/runtime-exceptions.json', '[]\n')
    write('benchmarks/type-budgets.json', '{ "7": { "match": 90 } }\n')
    expect(await findings('HEAD')).toEqual([])
  })

  it('allows @ts-expect-error in type tests and a removal that comes with new diagnostic expectations', async () => {
    write('type-tests/a.typecheck.ts', `${TYPE_TEST}// @ts-expect-error - another\nconst also: string = 2\n`)
    expect(await findings('HEAD')).toEqual([])
    write('type-tests/a.typecheck.ts', 'const bad: string = 1\n')
    write('scripts/check-diagnostics.ts', 'export const expected = ["ts-match: reworded"]\n')
    expect(await findings('HEAD')).toEqual([])
  })

  it('flags a generated file edited by hand when the generator says it is stale', async () => {
    write('README.md', '# Readme\n\n| edited | table |\n')
    expect(await findings('HEAD', STALE)).toEqual([
      'README.md:1 [no-cheating/generated-file] differs from what `bun run docs:benchmarks` writes; run it instead of editing the output',
    ])
    expect(await findings('HEAD', { available: false, current: () => false })).toEqual([])
  })
})
