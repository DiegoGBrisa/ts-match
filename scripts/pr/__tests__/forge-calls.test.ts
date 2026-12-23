import { beforeEach, describe, expect, it, vi } from 'vitest'
import { calls, resetCalls } from './cli-mock.js'

vi.mock('../cli.js', async (importOriginal) =>
  (await import('./cli-mock.js')).mockCli(await importOriginal<Record<string, unknown>>()),
)

const source = await import('../source.js')
const github = await import('../github.js')
const remote = await import('../source-remote.js')
const create = await import('../create.js')

beforeEach(resetCalls)

const PR_JSON = JSON.stringify({
  baseRefName: 'main',
  body: '## Summary',
  headRefOid: 'a'.repeat(40),
  isDraft: true,
  number: 47,
  state: 'OPEN',
  url: 'https://github.com/OpenWaggle/ts-match/pull/47',
})

describe('source.ts: the PR lifecycle through src', () => {
  it('views a PR with -R and decodes it', () => {
    calls.output.set('src pr view', PR_JSON)

    expect(source.viewPullRequest('47')).toMatchObject({ headRefOid: 'a'.repeat(40), number: 47 })
    expect(calls.ran[0]).toEqual([
      'src',
      'pr',
      'view',
      '47',
      '--json',
      'baseRefName,body,headRefOid,isDraft,number,state,url',
      '--repo',
      'OpenWaggle/ts-match',
    ])
  })

  it('refuses a PR view without the fields it needs', () => {
    calls.output.set('src pr view', '{"number":47}')

    expect(() => source.viewPullRequest(undefined)).toThrow(/Unexpected pr view shape/)
    expect(calls.ran[0]?.slice(0, 4)).toEqual(['src', 'pr', 'view', 'ow/current'])
  })

  it('finds an open PR for the branch, and treats a failed list as none', () => {
    calls.output.set('src pr list', '[{"url":"https://x/pull/1"}]')
    expect(source.openPullRequestUrl('ow/x')).toBe('https://x/pull/1')
    calls.output.clear()
    expect(source.openPullRequestUrl('ow/x')).toBeUndefined()
  })

  it('creates, edits the body, comments and marks ready through src', () => {
    calls.output.set('src pr comment', 'https://github.com/OpenWaggle/ts-match/pull/47#issuecomment-9\n')
    calls.output.set('src pr edit', '')

    expect(source.createDraftPullRequest(['pr', 'create', '--draft'])).toEqual({ cli: 'src', created: true })
    source.editPullRequestBody(47, 'body')
    expect(source.addPullRequestComment({ body: 'x', prNumber: 47, scratchName: 'c.md' })).toBe(
      'https://github.com/OpenWaggle/ts-match/pull/47#issuecomment-9',
    )
    expect(source.markPullRequestReady(47)).toEqual({ cli: 'src', ready: true })
    expect(calls.ran.map((line) => line.slice(0, 3).join(' '))).toEqual([
      'src pr create',
      'src pr edit',
      'src pr comment',
      'src pr ready',
    ])
    expect(calls.ran[1]).toEqual([
      'src',
      'pr',
      'edit',
      '47',
      '--body-file',
      '.tmp/pr/body.md',
      '--repo',
      'OpenWaggle/ts-match',
    ])
  })
})

describe('github.ts: what stays on gh', () => {
  it('lists comments and edits one in place under the named repository', () => {
    calls.output.set(
      'gh api --paginate repos/OpenWaggle/ts-match/issues/47/comments',
      '{"id":1,"author":"me","body":"x"}\n',
    )
    calls.output.set('gh api --method PATCH', '{"id":1,"html_url":"https://x#issuecomment-1"}')

    expect(github.listIssueComments(47)).toEqual([{ author: 'me', body: 'x', id: 1 }])
    expect(github.updateIssueComment({ body: 'y', commentId: 1, scratchName: 'c.md' })).toBe('https://x#issuecomment-1')
    expect(calls.ran[1]).toContain('repos/OpenWaggle/ts-match/issues/comments/1')
  })

  it('tells whether GitHub has an open PR for a branch', () => {
    calls.output.set('gh pr list --repo OpenWaggle/ts-match --head ow/a', '1')
    calls.output.set('gh pr list --repo OpenWaggle/ts-match --head ow/b', '0')

    expect(github.hasGithubPullRequest('ow/a')).toBe(true)
    expect(github.hasGithubPullRequest('ow/b')).toBe(false)
  })

  it('waits for the GitHub PR and reports a gh failure as unknown', async () => {
    const quick = { attempts: 2, intervalMs: 1 }
    calls.output.set('gh pr list --repo OpenWaggle/ts-match --head ow/a', '1')
    calls.output.set('gh pr list --repo OpenWaggle/ts-match --head ow/b', '0')

    await expect(create.waitForGithubPullRequest('ow/a', quick)).resolves.toBe('open')
    await expect(create.waitForGithubPullRequest('ow/b', quick)).resolves.toBe('missing')
    expect(calls.ran.filter((line) => line.includes('ow/b'))).toHaveLength(2)
    await expect(create.waitForGithubPullRequest('ow/no-gh', quick)).resolves.toBe('unknown')
  })

  it('sends owner and name as raw strings and the PR number typed', () => {
    calls.output.set('gh api graphql', '{"data":{"ok":true}}')

    expect(github.graphql('query', { number: '47' })).toEqual({ ok: true })
    expect(calls.ran[0]).toEqual([
      'gh',
      'api',
      'graphql',
      '-f',
      'query=query',
      '-f',
      'name=ts-match',
      '-f',
      'owner=OpenWaggle',
      '-F',
      'number=47',
    ])
  })

  it('reads REST pages under the repository and reruns one job', () => {
    calls.output.set('gh api --paginate --slurp', '[[]]')

    expect(github.restGet('commits/abc/check-runs')).toEqual([[]])
    expect(github.rerunJob(5)).toBe(true)
    expect(calls.ran[1]).toEqual(['gh', 'run', 'rerun', '--job', '5', '--repo', 'OpenWaggle/ts-match'])
  })
})

describe('source-remote.ts: pushing the PR branch to Source', () => {
  it('adds the Source remote when missing, then pushes with an upstream', () => {
    remote.pushBranchToSource('ow/x')

    expect(calls.ran.map((line) => line.join(' '))).toEqual([
      'git remote get-url source',
      'git remote add source https://source.tanstack.com/@OpenWaggle/ts-match.git',
      'git rev-parse refs/remotes/source/ow/x',
      'git push --set-upstream source ow/x',
    ])
  })

  it('skips the push when Source already has HEAD', () => {
    calls.output.set('git remote get-url source', 'https://source.tanstack.com/@OpenWaggle/ts-match.git')
    calls.output.set('git rev-parse refs/remotes/source/ow/x', 'h'.repeat(40))
    remote.pushBranchToSource('ow/x')

    expect(calls.ran.some((line) => line.includes('push'))).toBe(false)
  })

  it('refuses a source remote that points elsewhere, and a failed push', () => {
    calls.output.set('git remote get-url source', 'https://example.test/other.git')
    expect(() => remote.pushBranchToSource('ow/x')).toThrow(/expected https:\/\/source\.tanstack\.com/)

    calls.output.set('git remote get-url source', 'https://source.tanstack.com/@OpenWaggle/ts-match.git')
    calls.succeed = false
    expect(() => remote.pushBranchToSource('ow/x')).toThrow(/git push to source failed/)
  })
})
