import { isMatching, P } from 'ts-match-stable'
import { commandOutput, parseJson, runInherited, writeScratchFile } from './cli.js'
import { decode } from './decode.js'
import { REPOSITORY, repositoryPath } from './forge.js'

/**
 * What ADR 0005 keeps on GitHub through `gh`: GraphQL review state (threads, reviews, reactions,
 * bot comments), check runs and annotations, job reruns, the comment list with numeric ids, and
 * editing one comment in place, which `src` can do only for the author's last comment.
 */

const isCommentLine = isMatching({ author: P.string, body: P.string, id: P.number })
const isSavedComment = isMatching({ html_url: P.string, id: P.number })
const isGraphqlResponse = isMatching({ data: P.any })

export function viewerLogin() {
  return commandOutput('gh', ['api', 'user', '--jq', '.login'])
}

export function listIssueComments(prNumber: number) {
  const output = commandOutput('gh', [
    'api',
    '--paginate',
    repositoryPath(`issues/${String(prNumber)}/comments?per_page=100`),
    '--jq',
    '.[] | {id, author: .user.login, body}',
  ])
  return output
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => decode(isCommentLine, parseJson(line), 'issue comment'))
}

/**
 * Whether GitHub has an open PR from `branch`. Source opens the GitHub PR only when its GitHub
 * connection may push the branch; a branch that changes `.github/workflows/` needs the `workflow`
 * permission, and without it the PR stays on Source only.
 */
export function hasGithubPullRequest(branch: string) {
  const output = commandOutput('gh', [
    'pr',
    'list',
    '--repo',
    REPOSITORY,
    '--head',
    branch,
    '--state',
    'open',
    '--json',
    'number',
    '--jq',
    'length',
  ])
  return output.trim() !== '0' && output.trim().length > 0
}

/** Replaces the body of comment `commentId`; returns the comment URL. */
export function updateIssueComment(input: {
  readonly body: string
  readonly commentId: number
  readonly scratchName: string
}) {
  const file = writeScratchFile(input.scratchName, input.body)
  const output = commandOutput('gh', [
    'api',
    '--method',
    'PATCH',
    repositoryPath(`issues/comments/${String(input.commentId)}`),
    '-F',
    `body=@${file}`,
  ])
  return decode(isSavedComment, parseJson(output), 'saved comment').html_url
}

const [OWNER = '', NAME = ''] = REPOSITORY.split('/')

/** Runs a GraphQL query with `owner` and `name` set; `after` stays a raw string, the rest go typed. */
export function graphql(query: string, variables: Readonly<Record<string, string>>) {
  const fields = Object.entries({ name: NAME, owner: OWNER, ...variables }).flatMap(([key, value]) => [
    key === 'after' || key === 'owner' || key === 'name' ? '-f' : '-F',
    `${key}=${value}`,
  ])
  const output = commandOutput('gh', ['api', 'graphql', '-f', `query=${query}`, ...fields])
  const data: unknown = decode(isGraphqlResponse, parseJson(output), 'GraphQL response').data
  return data
}

/** Every page of a REST list endpoint under the repository, one array entry per page. */
export function restGet(endpoint: string) {
  return parseJson(commandOutput('gh', ['api', '--paginate', '--slurp', repositoryPath(endpoint)]))
}

/** Reruns one GitHub Actions job; true when gh accepted the rerun. */
export function rerunJob(jobId: number) {
  return runInherited('gh', ['run', 'rerun', '--job', String(jobId), '--repo', REPOSITORY])
}
