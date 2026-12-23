import { setTimeout as sleep } from 'node:timers/promises'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { commandOutput, currentBranch, isWorkingTreeClean, PrScriptError, reportFailure, userArgs } from './cli.js'
import {
  buildCreateArgs,
  isHelpRequest,
  missingTemplateHeadings,
  parseCreateArgs,
  PULL_REQUEST_TEMPLATE_PATH,
} from './create-args.js'
import { FORGE_ACTIONS, REPOSITORY, SOURCE_REMOTE } from './forge.js'
import { hasGithubPullRequest } from './github.js'
import { createDraftPullRequest, openPullRequestUrl } from './source.js'
import { pushBranchToSource } from './source-remote.js'
import { titlePolicyViolations } from './title-policy.js'

function printHelp() {
  console.log(`Usage: bun run pr:create -- --title "<conventional subject>" --body-file <path> [pr create flags]

Pushes the current branch to the ${SOURCE_REMOTE.name} remote, which syncs it to GitHub, then opens a
draft PR against main through \`${FORGE_ACTIONS.createPullRequest} pr create\`.
  (${SOURCE_REMOTE.url})

  --title, -t       PR title. It becomes the squash commit subject, and release-please reads it to pick
                    the version bump: a change to src/, skills/ts-match/ or package.json exports or files
                    needs feat or fix, or ! for a breaking public API or type change.
  --body-file, -F   Body written from ${PULL_REQUEST_TEMPLATE_PATH}; every template ## heading must stay.
  --base, -B        Base branch (default main).

Other pr create flags (--label, --reviewer, --fixes) pass through. The PR is always a draft.`)
}

function readBody(bodyFile: string) {
  // `bun run` starts scripts in the repository root, so a relative path resolves from there.
  const resolved = path.resolve(bodyFile)
  const body = readFileSync(resolved, 'utf8')
  if (body.trim().length === 0) {
    throw new PrScriptError(`${bodyFile} is empty.`)
  }
  return { body, resolved }
}

function assertFeatureBranch(base: string) {
  const branch = currentBranch()
  if (branch === base || branch === 'HEAD') {
    throw new PrScriptError(`Current branch is ${branch}; create a feature branch first.`)
  }
  if (!isWorkingTreeClean()) {
    console.warn('pr:create: the working tree has uncommitted changes; they are not in the PR.')
  }
  return branch
}

function assertNoOpenPr(branch: string) {
  const existing = openPullRequestUrl(branch)
  if (existing !== undefined && existing.length > 0) {
    throw new PrScriptError(`${branch} already has an open PR: ${existing}`)
  }
}

const GITHUB_PR_ATTEMPTS = 12
const GITHUB_PR_INTERVAL_MS = 5000

/**
 * Source opens the GitHub PR shortly after its own push, so this asks GitHub for up to a minute.
 * A `gh` failure (not installed, logged out, offline) is `unknown`, never a failed `pr:create`:
 * the PR already exists by then, and a retry would only hit "already has an open PR".
 */
export async function waitForGithubPullRequest(
  branch: string,
  options: { readonly attempts: number; readonly intervalMs: number } = {
    attempts: GITHUB_PR_ATTEMPTS,
    intervalMs: GITHUB_PR_INTERVAL_MS,
  },
) {
  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    try {
      if (hasGithubPullRequest(branch)) return 'open' as const
    } catch {
      return 'unknown' as const
    }
    if (attempt < options.attempts) await sleep(options.intervalMs)
  }
  return 'missing' as const
}

async function main() {
  const args = userArgs()
  if (isHelpRequest(args)) {
    printHelp()
    return
  }
  const request = parseCreateArgs(args)
  const { body, resolved } = readBody(request.bodyFile)
  const template = readFileSync(PULL_REQUEST_TEMPLATE_PATH, 'utf8')
  const missing = missingTemplateHeadings(template, body)
  if (missing.length > 0) {
    throw new PrScriptError(
      `The body is missing template sections: ${missing.join(', ')}. Start from ${PULL_REQUEST_TEMPLATE_PATH}.`,
    )
  }
  const branch = assertFeatureBranch(request.base)
  const violations = titlePolicyViolations({ base: request.base, title: request.title })
  if (violations.length > 0) {
    throw new PrScriptError(`title policy failed:\n${violations.join('\n')}`)
  }
  assertNoOpenPr(branch)
  pushBranchToSource(branch)
  const { cli, created } = createDraftPullRequest(buildCreateArgs({ ...request, bodyFile: resolved, head: branch }))
  if (!created) {
    throw new PrScriptError(`${cli} pr create failed; check the forge before retrying.`)
  }
  console.log(`pr:create: draft PR for ${branch} at ${commandOutput('git', ['rev-parse', '--short', 'HEAD'])}`)
  const onGithub = await waitForGithubPullRequest(branch)
  if (onGithub === 'unknown') {
    console.warn(
      'pr:create: could not ask GitHub whether the PR exists there (gh failed); check `gh pr view` yourself.',
    )
  } else if (onGithub === 'missing') {
    console.warn(
      [
        'pr:create: the PR is on Source only; GitHub has no PR for this branch, so GitHub Actions will not run.',
        'Source could not push the branch to GitHub (a branch that changes .github/workflows/ needs the',
        "GitHub connection's workflow permission). Push the same branch to origin, then open it on GitHub:",
        `  git push origin HEAD:refs/heads/${branch}`,
        `  src github-sync open <number> -R ${REPOSITORY}`,
        'Or reconnect GitHub on Source (Settings > Connected accounts) with the workflow permission.',
      ].join('\n'),
    )
  }
}

if (import.meta.main) {
  try {
    await main()
  } catch (error: unknown) {
    reportFailure('pr:create', error)
  }
}
