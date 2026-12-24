import { describe, expect, it } from 'vitest'
import { addedLines } from '../added-lines.js'
import { formatFinding } from '../findings.js'
import { lintConfigFindings } from '../lint-config.js'
import { negativeAssertionFindings } from '../negative-assertions.js'
import { ratchetFindings } from '../ratchets.js'
import { skippedTestFindings, testSubjects } from '../skipped-tests.js'
import { newSuppressions } from '../suppressions.js'

const lines = (...text: string[]) => `${text.join('\n')}\n`

describe('added lines', () => {
  it('counts a moved or re-indented line as unchanged', () => {
    expect(addedLines('a\n  b\nc\n', 'c\nb\na\nd\n')).toEqual([{ line: 4, text: 'd' }])
  })
})

describe('lint config loosening', () => {
  const eslint = lines(
    'export default tseslint.config(',
    '  {',
    "    ignores: ['dist/**'],",
    '  },',
    '  {',
    '    rules: {',
    "      complexity: ['error', { max: 15 }],",
    "      'no-empty': ['error', { allowEmptyCatch: false }],",
    "      'local/no-rule-bypass-comments': 'error',",
    '    },',
    '  },',
    ')',
  )
  const messages = (after: string, file = 'eslint.config.mjs', before = eslint) =>
    lintConfigFindings(file, before, after).map(formatFinding)

  it('blocks a rule turned off, a raised limit, a loosened option and a dropped rule', () => {
    const after = eslint
      .replace('max: 15', 'max: 20')
      .replace('allowEmptyCatch: false', 'allowEmptyCatch: true')
      .replace("      'local/no-rule-bypass-comments': 'error',\n", "      'no-console': 'warn',\n")
    expect(messages(after)).toEqual([
      'eslint.config.mjs:7 [no-cheating/lint-config] max raised from 15 to 20 with no comment saying why; fix the code, or add the reason above the entry',
      'eslint.config.mjs:8 [no-cheating/lint-config] allowEmptyCatch set to true with no comment saying why; fix the code, or add the reason above the entry',
      'eslint.config.mjs:9 [no-cheating/lint-config] rule turned off or down to a warning with no comment saying why; fix the code, or add the reason above the entry',
      'eslint.config.mjs:1 [no-cheating/lint-config] local/no-rule-bypass-comments no longer set to error; keep it, or set it off with the reason',
    ])
  })

  it('passes a loosening that states its reason, and any tightening', () => {
    const reasoned = eslint.replace(
      "      complexity: ['error', { max: 15 }],",
      "      // The parser state machine is one function by design.\n      complexity: ['error', { max: 18 }],",
    )
    expect(messages(reasoned)).toEqual([])
    expect(messages(eslint.replace('max: 15', 'max: 12'))).toEqual([])
  })

  it('blocks a new fallow entry with no reason', () => {
    const before = lines('{', '  "entry": [', '    "src/index.ts"', '  ]', '}')
    const after = lines('{', '  "entry": [', '    "src/index.ts",', '    "src/legacy.ts"', '  ]', '}')
    expect(messages(after, '.fallowrc.json', before)).toEqual([
      '.fallowrc.json:4 [no-cheating/lint-config] new entry under entry with no comment saying why; fix the code, or add the reason above the entry',
    ])
  })
})

describe('suppressions and casts', () => {
  it('ignores the files that name the directives on purpose and casts in type tests', () => {
    expect(newSuppressions('eslint-rules/rules/no-rule-bypass-comments.ts', '', '// eslint-disable\n')).toEqual([])
    expect(newSuppressions('type-tests/a.typecheck.ts', '', 'const x = y as never\n// @ts-expect-error\n')).toEqual([])
    expect(newSuppressions('src/match/__typecheck__/a.typecheck.ts', '', '// @ts-ignore\n')).toHaveLength(1)
  })

  it('counts an existing suppression once, even when it moved', () => {
    expect(newSuppressions('src/a.ts', '// @ts-ignore\nx\n', 'x\n// @ts-ignore\n')).toEqual([])
  })
})

describe('tests and fixtures', () => {
  it('maps test files to their subjects', () => {
    expect(testSubjects('src/match/__tests__/runtime.test.ts')).toContain('src/match/runtime.ts')
    expect(testSubjects('src/match/__typecheck__/runtime.typecheck.ts')).toContain('src/match/runtime.ts')
    expect(testSubjects('src/match/runtime.ts')).toEqual([])
  })

  it('takes a conditional skip with a comment above it', () => {
    const before = "it('a', () => {})\n"
    expect(skippedTestFindings('tests/a.test.ts', before, `// Needs Temporal.\nit.skipIf(x)('b', () => {})\n`)).toEqual(
      [],
    )
    expect(skippedTestFindings('tests/a.test.ts', before, "it.todo('b')\n")).toHaveLength(1)
  })

  it('matches a removed assertion with one added in another fixture', () => {
    const assertion = '// @ts-expect-error\nbad()\n'
    expect(
      negativeAssertionFindings([
        { file: 'type-tests/a.typecheck.ts', before: assertion, after: 'ok()\n' },
        { file: 'type-tests/b.typecheck.ts', before: undefined, after: assertion },
      ]),
    ).toEqual([])
    expect(
      negativeAssertionFindings([{ file: 'src/a/__typecheck__/a.typecheck.ts', before: assertion, after: 'ok()\n' }]),
    ).toHaveLength(1)
  })
})

describe('budgets', () => {
  it('blocks a raised memory cap and passes a lowered one', () => {
    const before = 'export const MEMORY_INDEX_TOKEN_CAP = 2_000\n'
    expect(ratchetFindings('scripts/standards/agent-memory.ts', before, before.replace('2_000', '3_000'))).toHaveLength(
      1,
    )
    expect(ratchetFindings('scripts/standards/agent-memory.ts', before, before.replace('2_000', '1_500'))).toEqual([])
  })

  it('leaves a new budget file to review', () => {
    expect(ratchetFindings('benchmarks/bundle-budgets.json', undefined, '{ "match": 1 }')).toEqual([])
  })
})
