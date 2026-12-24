import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { commitMessageSubject, validateCommitMessage } from '../../check-conventional-commits.js'
import { nulSeparated, partiallyStagedMessage, planPreCommitFormat } from '../pre-commit.js'
import { type PushGit, type RefUpdate, localPushGit, parseRefUpdates, planPrePush, scriptCommand } from '../pre-push.js'

const ZERO = '0000000000000000000000000000000000000000'
const OLD = 'a'.repeat(40)
const NEW = 'b'.repeat(40)
const UNKNOWN = 'c'.repeat(40)
const REPOSITORY_ROOT = path.resolve(import.meta.dirname, '../../..')

/** A history where OLD is an ancestor of NEW and UNKNOWN was never fetched. */
const GIT: PushGit = {
  commitExists: (sha) => sha === OLD || sha === NEW,
  isAncestor: (ancestor, descendant) => ancestor === descendant || (ancestor === OLD && descendant === NEW),
}

function update(remoteRef: string, localSha: string, remoteSha: string) {
  return { localRef: 'refs/heads/feature', localSha, remoteRef, remoteSha } satisfies RefUpdate
}

const scratch = mkdtempSync(path.join(tmpdir(), 'git-hooks-'))

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true })
})

describe('commit-msg', () => {
  it('reads the subject past comments, blank lines and the verbose diff', () => {
    expect(commitMessageSubject('# Please enter\n\n  feat: x  \n\nbody')).toBe('feat: x')
    expect(commitMessageSubject('# ------------------------ >8 ------------------------\nfix: y')).toBe('')
  })

  it('accepts Conventional Commits and the subjects git and autosquash write', () => {
    for (const message of ['feat: x', 'fix(hooks)!: y\n\nbody', 'Merge branch main into feature', 'fixup! feat: x']) {
      expect(validateCommitMessage(message)).toEqual([])
    }
  })

  it('rejects other subjects and empty messages', () => {
    expect(validateCommitMessage('update stuff')[0]).toMatch(/not a Conventional Commit subject/u)
    expect(validateCommitMessage('feature: x')).toHaveLength(1)
    expect(validateCommitMessage('# only a comment\n')).toEqual(['The commit message is empty.'])
  })

  it('runs as the commit-msg hook does, on a message file', () => {
    const check = (message: string) => {
      const file = path.join(scratch, 'COMMIT_EDITMSG')
      writeFileSync(file, message)
      return spawnSync('sh', ['.husky/commit-msg', file], { cwd: REPOSITORY_ROOT, encoding: 'utf8' })
    }
    expect(check('feat(check): add the step graph\n').status).toBe(0)
    const rejected = check('wip\n')
    expect(rejected.status).toBe(1)
    expect(rejected.stderr).toMatch(/^commit-msg: "wip" is not a Conventional Commit subject/u)
  })
})

describe('pre-commit', () => {
  it('formats fully staged files and leaves partially staged ones alone, by name', () => {
    expect(planPreCommitFormat(['a.ts', 'b.ts', 'c.md'], ['b.ts', 'other.ts'])).toEqual({
      format: ['a.ts', 'c.md'],
      partiallyStaged: ['b.ts'],
    })
    expect(partiallyStagedMessage('b.ts')).toMatch(/^pre-commit: b\.ts has unstaged changes/u)
  })

  it('splits NUL-separated git output, keeping spaces in paths', () => {
    expect(nulSeparated('a b.ts\0dir/c.ts\0')).toEqual(['a b.ts', 'dir/c.ts'])
    expect(nulSeparated('')).toEqual([])
  })
})

describe('pre-push', () => {
  it('parses the ref updates git writes to stdin', () => {
    expect(parseRefUpdates(`refs/heads/feature ${NEW} refs/heads/feature ${OLD}\n\n`)).toEqual([
      update('refs/heads/feature', NEW, OLD),
    ])
  })

  it('runs verify for a fast-forward, a new branch and a push to main', () => {
    for (const updates of [
      [update('refs/heads/feature', NEW, OLD)],
      [update('refs/heads/feature', NEW, ZERO)],
      [update('refs/heads/main', NEW, OLD)],
    ]) {
      expect(planPrePush(updates, GIT)).toEqual({ kind: 'run', script: 'verify' })
    }
    expect(scriptCommand('verify')).toEqual([
      '-u',
      'GIT_DIR',
      '-u',
      'GIT_WORK_TREE',
      '-u',
      'GIT_INDEX_FILE',
      'bun',
      'run',
      'verify',
    ])
  })

  it('refuses a push that drops commits from the remote, with no override', () => {
    const plan = planPrePush([update('refs/heads/feature', OLD, NEW)], GIT)
    expect(plan.kind === 'reject' ? plan.message : '').toMatch(/refusing a force push to refs\/heads\/feature/u)
  })

  it.each([
    ['an ow/ PR branch replayed onto main', [update('refs/heads/ow/pr', OLD, NEW)], 'run'],
    ['a rewrite of main', [update('refs/heads/main', OLD, NEW)], 'reject'],
    ['a push over unfetched remote commits', [update('refs/heads/feature', NEW, UNKNOWN)], 'reject'],
    ['an ow/ push over an unfetched remote sha', [update('refs/heads/ow/pr', NEW, UNKNOWN)], 'reject'],
    [
      'an ow/ rewrite pushed with a non-ow/ rewrite',
      [update('refs/heads/ow/pr', OLD, NEW), update('refs/heads/feature', OLD, NEW)],
      'reject',
    ],
    ['deleting an ow/ branch', [update('refs/heads/ow/old', ZERO, OLD)], 'skip'],
    ['deleting main', [update('refs/heads/main', ZERO, OLD)], 'reject'],
    ['deleting a tag', [update('refs/tags/v1.0.0', ZERO, OLD)], 'reject'],
    [
      'deleting a shared branch with an ow/ push',
      [update('refs/heads/ow/pr', NEW, OLD), update('refs/heads/x', ZERO, OLD)],
      'reject',
    ],
  ])('%s gives %s', (_name, updates, kind) => {
    expect(planPrePush(updates, GIT).kind).toBe(kind)
  })
})

describe('pre-push against a real repository', () => {
  const directory = path.join(scratch, 'repository')
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Tests', '-c', 'user.email=tests@example.com', ...args], {
      cwd: directory,
      encoding: 'utf8',
    }).trim()
  const commit = (message: string) => {
    writeFileSync(path.join(directory, 'file.txt'), `${message}\n`)
    git('add', 'file.txt')
    git('commit', '-q', '-m', message)
    return git('rev-parse', 'HEAD')
  }
  execFileSync('git', ['init', '-q', '-b', 'feature', directory])
  const base = commit('feat: base')
  const pushed = commit('feat: pushed')
  git('reset', '-q', '--hard', base)
  const amended = commit('feat: amended')
  const repository = localPushGit(directory)

  it('lets a fast-forward through and refuses an amended commit over the published one', () => {
    expect(planPrePush([update('refs/heads/feature', pushed, base)], repository)).toEqual({
      kind: 'run',
      script: 'verify',
    })
    expect(planPrePush([update('refs/heads/feature', amended, pushed)], repository).kind).toBe('reject')
  })
})
