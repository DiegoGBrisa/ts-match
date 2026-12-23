import { describe, expect, it } from 'vitest'
import { describeSelection, selectUnitTests, vitestCommand } from '../affected-unit-tests.js'

const REPOSITORY = [
  'src/match/runtime.ts',
  'src/match/__tests__/index.test.ts',
  'src/patterns/__tests__/editor-dx.test.ts',
  'src/cli/__tests__/index.test.ts',
  'scripts/check/__tests__/check-runner.test.ts',
  'README.md',
]

describe('selectUnitTests', () => {
  it('runs nothing when no file changed, and everything without a merge base', () => {
    expect(selectUnitTests([], REPOSITORY)).toEqual({ kind: 'none' })
    expect(selectUnitTests(undefined, REPOSITORY)).toEqual({
      kind: 'whole-tier',
      reason: 'no merge base to compare with',
    })
    expect(vitestCommand({ kind: 'none' })).toBeUndefined()
  })

  it.each(['bun.lock', 'package.json', 'vitest.coverage.config.ts', 'tsconfig.type-tests.json'])(
    'runs everything when %s changed',
    (file) => {
      expect(selectUnitTests(['src/match/runtime.ts', file], REPOSITORY)).toEqual({
        kind: 'whole-tier',
        reason: `${file} changed`,
      })
    },
  )

  it('relates a source change through the module graph and adds the editor-DX tests', () => {
    expect(selectUnitTests(['src/match/runtime.ts'], REPOSITORY)).toEqual({
      kind: 'related',
      files: ['src/match/runtime.ts', 'src/patterns/__tests__/editor-dx.test.ts'],
    })
  })

  it('adds the tests that read files from disk for any other change', () => {
    const selection = selectUnitTests(['README.md'], REPOSITORY)
    expect(selection).toEqual({
      kind: 'related',
      files: ['README.md', 'src/cli/__tests__/index.test.ts', 'scripts/check/__tests__/check-runner.test.ts'],
    })
    expect(describeSelection(selection, 1)).toBe('tests: those affected by 1 changed files')
    const command: string[] = [...(vitestCommand(selection) ?? [])]
    expect(command.slice(command.indexOf('related'))).toEqual([
      'related',
      '--run',
      '--passWithNoTests',
      'README.md',
      'src/cli/__tests__/index.test.ts',
      'scripts/check/__tests__/check-runner.test.ts',
    ])
  })
})
