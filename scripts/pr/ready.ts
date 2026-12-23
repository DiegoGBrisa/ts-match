import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  currentHeadSha,
  flagValue,
  hasFlag,
  isWorkingTreeClean,
  positionalArgument,
  PrScriptError,
  reportFailure,
  upstreamSha,
  userArgs,
  writeScratchFile,
} from './cli.js'
import { FORGE_ACTIONS } from './forge.js'
import { runReadyGate } from './gate.js'
import { viewerLogin } from './github.js'
import { computeBlastRadius, publishReadyRecord } from './ready-publish.js'
import { renderReviewEvidenceComment, reviewEvidenceViolations, reviewedShaViolations } from './review-evidence.js'
import { markPullRequestReady, viewPullRequest } from './source.js'

const VALUE_FLAGS: ReadonlySet<string> = new Set(['--reviewed-sha', '--review-file'])

function printHelp() {
  console.log(`Usage: bun run pr:ready -- [pr] --reviewed-sha <sha> --review-file <path> [--dry-run]

Marks a draft PR ready after an independent review of the exact HEAD.

  pr              PR number, URL or branch; defaults to the current branch's PR
  --reviewed-sha  Full SHA the fresh-context reviewer reviewed; must equal HEAD and the PR head
  --review-file   Converged review summary (rounds, P0-P3, how each was handled) with a reviewed-sha line
  --dry-run       Run the checks and the gate, write .tmp/pr/ files, change nothing on the forge

The gate runs bun run check (with the type, bundle and runtime budgets), pack:check and
bench:runtime:check, each logged to .tmp/pr/gate-<script>.log; a missing script fails it. Then it publishes the blast radius (a PR body section and a
sticky comment, with type, bundle and runtime deltas), posts the review evidence comment and runs
\`${FORGE_ACTIONS.markReady} pr ready\`.`)
}

function readEvidence(file: string | undefined) {
  if (file === undefined) {
    throw new PrScriptError('--review-file is required: the converged review summary to post.')
  }
  return readFileSync(path.resolve(file), 'utf8')
}

function assertSynced() {
  if (!isWorkingTreeClean()) {
    throw new PrScriptError('The working tree is dirty. Commit and push, then review again.')
  }
  const head = currentHeadSha()
  if (upstreamSha() !== head) {
    throw new PrScriptError('HEAD differs from its upstream. Push, then review again.')
  }
  return head
}

/** Refuses unless the PR is open and the review covers HEAD, which is also the PR head. */
function checkedPullRequest(args: readonly string[], evidence: string, headSha: string) {
  const reviewedSha = flagValue(args, '--reviewed-sha')
  const pr = viewPullRequest(positionalArgument(args, VALUE_FLAGS))
  if (pr.state !== 'OPEN') {
    throw new PrScriptError(`PR #${String(pr.number)} is ${pr.state.toLowerCase()}.`)
  }
  const violations = [
    ...reviewedShaViolations({ headSha, prHeadSha: pr.headRefOid, reviewedSha }),
    ...reviewEvidenceViolations(evidence, reviewedSha ?? ''),
  ]
  if (violations.length > 0) {
    throw new PrScriptError(violations.join('\n'))
  }
  return pr
}

function main() {
  const args = userArgs()
  if (hasFlag(args, '--help', '-h')) {
    printHelp()
    return
  }
  const dryRun = hasFlag(args, '--dry-run')
  const evidence = readEvidence(flagValue(args, '--review-file'))
  const headSha = assertSynced()
  const pr = checkedPullRequest(args, evidence, headSha)
  const gate = runReadyGate()
  if (!gate.passed) {
    throw new PrScriptError('The gate failed; PR left as it was.')
  }
  if (currentHeadSha() !== headSha || !isWorkingTreeClean()) {
    throw new PrScriptError('The gate changed HEAD or the working tree. Commit, push, review again.')
  }
  // Read the PR again: the gate takes minutes, and the body or head may have moved meanwhile.
  const current = viewPullRequest(String(pr.number))
  if (current.headRefOid !== headSha) {
    throw new PrScriptError(`The PR head moved to ${current.headRefOid} during the gate. Review again.`)
  }
  const blastRadius = computeBlastRadius({
    base: pr.baseRefName,
    gateCommands: gate.commands,
    headSha,
    runtimeLogPath: gate.runtimeLogPath,
  })
  console.log(
    `blast radius: ${blastRadius.risk} risk, ${String(blastRadius.changedFileCount)} files (${blastRadius.reportPath})`,
  )
  if (dryRun) {
    writeScratchFile('blast-radius-section.md', blastRadius.summary('<blast-radius comment URL>'))
    writeScratchFile('code-review-comment.md', renderReviewEvidenceComment(evidence))
    console.log(
      `dry-run: wrote .tmp/pr/; would publish the blast radius and review evidence on ${pr.url}, then pr ready`,
    )
    return
  }
  const { reportUrl, reviewUrl } = publishReadyRecord({ blastRadius, evidence, pr: current, viewer: viewerLogin() })
  console.log(`blast-radius comment: ${reportUrl}\nreview evidence: ${reviewUrl}`)
  if (pr.isDraft) {
    const { cli, ready } = markPullRequestReady(pr.number)
    if (!ready) {
      throw new PrScriptError(`${cli} pr ready failed after publishing; run it again or check the PR.`)
    }
  }
  console.log(`pr:ready: ${pr.url} is ready for review. Next: /babysit.`)
}

try {
  main()
} catch (error: unknown) {
  reportFailure('pr:ready', error)
}
