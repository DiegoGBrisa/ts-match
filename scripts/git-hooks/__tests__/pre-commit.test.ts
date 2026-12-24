import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const REPOSITORY_ROOT = path.resolve(import.meta.dirname, '../../..')
const HOOK = path.join(REPOSITORY_ROOT, 'scripts/git-hooks/pre-commit.ts')
const directory = mkdtempSync(path.join(tmpdir(), 'pre-commit-'))

afterAll(() => {
  rmSync(directory, { recursive: true, force: true })
})

function git(...args: string[]) {
  return execFileSync('git', ['-c', 'user.name=Tests', '-c', 'user.email=tests@example.com', ...args], {
    cwd: directory,
    encoding: 'utf8',
  })
}

describe('pre-commit hook in a repository', () => {
  it('formats and restages fully staged files and names partially staged ones', () => {
    git('init', '-q')
    symlinkSync(path.join(REPOSITORY_ROOT, 'node_modules'), path.join(directory, 'node_modules'))
    copyFileSync(path.join(REPOSITORY_ROOT, '.prettierrc.json'), path.join(directory, '.prettierrc.json'))
    writeFileSync(path.join(directory, '.gitignore'), 'node_modules\n')
    writeFileSync(path.join(directory, 'staged.ts'), 'const a = {b:1}\n')
    writeFileSync(path.join(directory, 'partial.ts'), 'const c = {d:1}\n')
    git('add', '.')
    writeFileSync(path.join(directory, 'partial.ts'), 'const c = {d:2}\n')

    const result = spawnSync(process.execPath, [HOOK], { cwd: directory, encoding: 'utf8' })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('pre-commit: partial.ts has unstaged changes, so it was not formatted')
    expect(git('show', ':staged.ts')).toBe('const a = { b: 1 }\n')
    expect(git('show', ':partial.ts')).toBe('const c = {d:1}\n')
    expect(readFileSync(path.join(directory, 'partial.ts'), 'utf8')).toBe('const c = {d:2}\n')
  })
})
