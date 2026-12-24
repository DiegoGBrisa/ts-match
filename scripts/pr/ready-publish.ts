import { existsSync, readFileSync } from 'node:fs'
import { BENCHMARK_RESULT_FILES } from './benchmark-deltas.js'
import { parseNameStatus, renderBlastRadius } from './blast-radius.js'
import { commandOutput, fileAtRevision, writeScratchFile } from './cli.js'
import { listIssueComments, updateIssueComment } from './github.js'
import {
  BLAST_RADIUS_COMMENT_MARKER,
  BLAST_RADIUS_SECTION_END,
  BLAST_RADIUS_SECTION_START,
  CODE_REVIEW_COMMENT_MARKER,
  findStickyComment,
  replaceManagedSection,
} from './managed-content.js'
import { renderReviewEvidenceComment } from './review-evidence.js'
import { addPullRequestComment, editPullRequestBody, type PullRequestInfo } from './source.js'

const SHORT_SHA_LENGTH = 12

function optionalFile(filePath: string | undefined) {
  return filePath !== undefined && existsSync(filePath) ? readFileSync(filePath, 'utf8') : undefined
}

function defined<TKey extends string>(key: TKey, value: string | undefined) {
  return value === undefined ? {} : { [key]: value }
}

export function computeBlastRadius(input: {
  readonly base: string
  readonly gateCommands: readonly string[]
  readonly headSha: string
  readonly runtimeLogPath: string | undefined
}) {
  const mergeBase = commandOutput('git', ['merge-base', 'HEAD', `origin/${input.base}`])
  const range = `${mergeBase.slice(0, SHORT_SHA_LENGTH)}...${input.headSha.slice(0, SHORT_SHA_LENGTH)}`
  const changedFiles = parseNameStatus(
    commandOutput('git', ['diff', '--name-status', '--find-renames', `${mergeBase}...${input.headSha}`]),
  )
  const result = renderBlastRadius({
    benchmarks: {
      base: input.base,
      // The contract: results at the tip of the base branch against the working tree (clean, so HEAD).
      files: BENCHMARK_RESULT_FILES.map((path) => ({
        path,
        ...defined('previous', fileAtRevision(`origin/${input.base}`, path)),
        ...defined('current', optionalFile(path)),
      })),
      runtimeLog: optionalFile(input.runtimeLogPath),
    },
    changedFiles,
    gateCommands: input.gateCommands,
    headSha: input.headSha,
    packageJson: {
      ...defined('previous', fileAtRevision(mergeBase, 'package.json')),
      ...defined('current', fileAtRevision(input.headSha, 'package.json')),
    },
    range,
  })
  const reportPath = writeScratchFile('blast-radius.md', result.report)
  return { ...result, changedFileCount: changedFiles.length, reportPath }
}

/** Edits the viewer's comment carrying `marker`, or posts a new one; returns the comment URL. */
function saveStickyComment(input: {
  readonly body: string
  readonly comments: ReturnType<typeof listIssueComments>
  readonly marker: string
  readonly prNumber: number
  readonly scratchName: string
  readonly viewer: string
}) {
  const existing = findStickyComment(input.comments, input.marker, input.viewer)
  return existing === undefined
    ? addPullRequestComment({ body: input.body, prNumber: input.prNumber, scratchName: input.scratchName })
    : updateIssueComment({ body: input.body, commentId: existing.id, scratchName: input.scratchName })
}

/**
 * Writes the blast-radius comment, the managed PR body section and the review evidence comment.
 * Each comment is found again by its marker, so a rerun edits it instead of posting a duplicate.
 */
export function publishReadyRecord(input: {
  readonly blastRadius: ReturnType<typeof computeBlastRadius>
  readonly evidence: string
  readonly pr: PullRequestInfo
  readonly viewer: string
}) {
  const comments = listIssueComments(input.pr.number)
  const shared = { comments, prNumber: input.pr.number, viewer: input.viewer }
  const reportUrl = saveStickyComment({
    ...shared,
    body: input.blastRadius.report,
    marker: BLAST_RADIUS_COMMENT_MARKER,
    scratchName: 'blast-radius-comment.md',
  })
  editPullRequestBody(
    input.pr.number,
    replaceManagedSection({
      body: input.pr.body,
      end: BLAST_RADIUS_SECTION_END,
      section: input.blastRadius.summary(reportUrl),
      start: BLAST_RADIUS_SECTION_START,
    }),
  )
  const reviewUrl = saveStickyComment({
    ...shared,
    body: renderReviewEvidenceComment(input.evidence),
    marker: CODE_REVIEW_COMMENT_MARKER,
    scratchName: 'code-review-comment.md',
  })
  return { reportUrl, reviewUrl }
}
