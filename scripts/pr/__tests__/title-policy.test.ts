import { describe, expect, it } from 'vitest'
import { releasingPaths, titleViolations } from '../title-policy.js'

const violations = (title: string, changedPaths: readonly string[], packageFields?: readonly string[]) =>
  titleViolations({ changedPaths, packageFields, title })

describe('pr:create title policy', () => {
  it('refuses a title that is not a Conventional Commit subject', () => {
    expect(violations('Add matchBy groups', [])[0]).toMatch(/not a Conventional Commit subject/)
    expect(violations('style: x', [])[0]).toMatch(/types: feat, fix/)
  })

  it('accepts any allowed type when nothing that ships changed', () => {
    expect(violations('docs(readme): explain P.select', ['README.md', 'docs/design.md'])).toEqual([])
    expect(violations('test(match): cover tuples', ['src/match/__tests__/x.test.ts'])).toEqual([])
    expect(violations('chore: notes', ['src/match/README.md'])).toEqual([])
  })

  it('requires feat, fix or ! when src, the shipped skill or package exports change', () => {
    expect(violations('refactor(runtime): inline cache', ['src/runtime/core.ts'])[0]).toMatch(
      /"refactor" does not release.*src\/runtime\/core\.ts/,
    )
    expect(violations('docs(skill): tweak', ['skills/ts-match/SKILL.md'])).toHaveLength(1)
    expect(violations('revert: undo the cache', ['src/runtime/core.ts'])[0]).toMatch(/"revert" does not release/)
    expect(violations('chore: exports', ['package.json'], ['exports'])[0]).toMatch(/package\.json exports/)
    expect(violations('fix(runtime): inline cache', ['src/runtime/core.ts'])).toEqual([])
    expect(violations('feat(patterns): add P.uuid', ['src/patterns/primitives.ts'])).toEqual([])
    expect(violations('refactor(types)!: drop legacy overloads', ['src/types/index.ts'])).toEqual([])
  })

  it('ignores package.json fields that do not ship, and fails closed when it cannot read them', () => {
    expect(releasingPaths(['package.json'], ['scripts', 'devDependencies'])).toEqual([])
    expect(releasingPaths(['package.json'], ['files', 'scripts'])).toEqual(['package.json files'])
    expect(releasingPaths(['package.json'], undefined)).toEqual(['package.json (unreadable)'])
    expect(releasingPaths(['README.md'], undefined)).toEqual([])
  })

  it('lists at most five releasing paths', () => {
    const paths = Array.from({ length: 8 }, (_, index) => `src/runtime/f${String(index)}.ts`)
    const [message = ''] = violations('chore: many', paths)

    expect(message).toContain('f4.ts')
    expect(message).not.toContain('f5.ts')
  })
})
