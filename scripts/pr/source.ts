import { isMatching, P, type InferPattern } from 'ts-match-stable'
import {
  commandOutput,
  currentBranch,
  optionalCommandOutput,
  parseJson,
  runInherited,
  writeScratchFile,
} from './cli.js'
import { decode } from './decode.js'
import { forgeCommand } from './forge.js'

/**
 * The PR lifecycle actions ADR 0005 gives to TanStack Source: open a draft, view a PR, edit its body,
 * comment, mark it ready. Each goes through the CLI `FORGE_ACTIONS` names, `src` by default, with
 * gh's flags, which both CLIs take.
 */

const PULL_REQUEST_PATTERN = {
  baseRefName: P.string,
  body: P.string,
  headRefOid: P.string,
  isDraft: P.boolean,
  number: P.number,
  state: P.string,
  url: P.string,
}
const isPullRequest = isMatching(PULL_REQUEST_PATTERN)
const isPullRequestList = isMatching(P.array({ url: P.string }))
const COMMENT_URL_PATTERN = /https:\/\/\S+/

export type PullRequestInfo = InferPattern<typeof PULL_REQUEST_PATTERN>

/**
 * The PR for `selector` (number, URL or branch), else the current branch's PR. The branch is named
 * explicitly because both CLIs need a selector once `--repo` is given.
 */
export function viewPullRequest(selector: string | undefined) {
  const command = forgeCommand('viewPullRequest', [
    'pr',
    'view',
    selector ?? currentBranch(),
    '--json',
    Object.keys(PULL_REQUEST_PATTERN).join(','),
  ])
  return decode(isPullRequest, parseJson(commandOutput(command.executable, command.args)), 'pr view')
}

/** The URL of the open PR whose head is `branch`, or undefined when there is none or the read failed. */
export function openPullRequestUrl(branch: string) {
  const command = forgeCommand('listPullRequests', ['pr', 'list', '--head', branch, '--state', 'open', '--json', 'url'])
  const output = optionalCommandOutput(command.executable, command.args)
  return output === undefined ? undefined : decode(isPullRequestList, parseJson(output), 'pr list').at(0)?.url
}

/** Runs `pr create` with `args` (which carry `--draft`); `created` is true when it exited 0. */
export function createDraftPullRequest(args: readonly string[]) {
  const command = forgeCommand('createPullRequest', args)
  return { cli: command.cli, created: runInherited(command.executable, command.args) }
}

export function editPullRequestBody(prNumber: number, body: string) {
  const file = writeScratchFile('body.md', body)
  const command = forgeCommand('editPullRequestBody', ['pr', 'edit', String(prNumber), '--body-file', file])
  commandOutput(command.executable, command.args)
}

/** Posts a new PR comment from a scratch file; returns the comment URL the CLI prints. */
export function addPullRequestComment(input: {
  readonly body: string
  readonly prNumber: number
  readonly scratchName: string
}) {
  const file = writeScratchFile(input.scratchName, input.body)
  const command = forgeCommand('commentOnPullRequest', ['pr', 'comment', String(input.prNumber), '--body-file', file])
  const output = commandOutput(command.executable, command.args)
  return COMMENT_URL_PATTERN.exec(output)?.[0] ?? output
}

export function markPullRequestReady(prNumber: number) {
  const command = forgeCommand('markReady', ['pr', 'ready', String(prNumber)])
  return { cli: command.cli, ready: runInherited(command.executable, command.args) }
}
