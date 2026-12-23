import { commandOutput, fileAtRevision, mergeBaseWith, PrScriptError, runInherited } from './cli.js'
import { ALLOWED_TYPES as TITLE_TYPES } from '../check-conventional-commits.js'
import { changedPackageFields } from './package-json-risk.js'

/** The title follows the same commit policy as `scripts/check-conventional-commits.ts`. */
const TITLE_PATTERN = new RegExp(`^(?<type>${TITLE_TYPES.join('|')})(\\([a-z0-9._/-]+\\))?(?<breaking>!)?: .+`)
/**
 * release-please turns these into a release (release-please-config.json has changelog sections for
 * feat and fix only); `!` on any type is a major release. Revert a shipped change with a `fix:` title.
 */
const RELEASING_TYPES: ReadonlySet<string> = new Set(['feat', 'fix'])
const RELEASING_PACKAGE_FIELDS: ReadonlySet<string> = new Set(['exports', 'files'])
const MAX_LISTED_PATHS = 5
const NON_SHIPPING_SOURCE = /\/(?:__tests__|__typecheck__)\/|\.md$/

/** Paths whose change reaches npm users, so the squash subject must ask for a release. */
export function releasingPaths(changedPaths: readonly string[], packageFields: readonly string[] | undefined) {
  const sources = changedPaths.filter(
    (filePath) =>
      (filePath.startsWith('src/') && !NON_SHIPPING_SOURCE.test(filePath)) || filePath.startsWith('skills/ts-match/'),
  )
  const fields = changedPaths.includes('package.json')
    ? (packageFields ?? ['(unreadable)']).filter(
        (field) => field === '(unreadable)' || RELEASING_PACKAGE_FIELDS.has(field),
      )
    : []
  return [...sources, ...fields.map((field) => `package.json ${field}`)]
}

/**
 * Why the PR title cannot be the squash subject. GitHub squashes with the title as the commit
 * subject, and release-please reads that subject to pick the version bump, so a change that ships
 * needs `feat` or `fix`, or `!` for a breaking public API or type change.
 */
export function titleViolations(input: {
  readonly changedPaths: readonly string[]
  readonly packageFields: readonly string[] | undefined
  readonly title: string
}) {
  const parsed = TITLE_PATTERN.exec(input.title)
  if (parsed === null) {
    return [
      `The title "${input.title}" is not a Conventional Commit subject (types: ${TITLE_TYPES.join(', ')}; e.g. "fix(match): ...").`,
    ]
  }
  const releasing = releasingPaths(input.changedPaths, input.packageFields)
  const type = parsed.groups?.['type'] ?? ''
  if (releasing.length === 0 || RELEASING_TYPES.has(type) || parsed.groups?.['breaking'] === '!') {
    return []
  }
  const shown = releasing.slice(0, MAX_LISTED_PATHS).join(', ')
  return [
    `"${type}" does not release, but this PR changes what ships (${shown}). Use feat or fix, or add ! for a breaking change.`,
  ]
}

/**
 * The title check plus the commit check CI runs, scoped to this branch's commits through the merge
 * base with `origin/<base>`.
 */
export function titlePolicyViolations(input: { readonly base: string; readonly title: string }) {
  const baseline = mergeBaseWith(input.base)
  if (baseline === undefined) {
    throw new PrScriptError(`No merge base with origin/${input.base}. Run git fetch origin ${input.base} first.`)
  }
  const changedPaths = commandOutput('git', ['diff', '--name-only', `${baseline}...HEAD`])
    .split('\n')
    .filter((line) => line.length > 0)
  const packageFields = changedPackageFields(
    fileAtRevision(baseline, 'package.json'),
    fileAtRevision('HEAD', 'package.json'),
  )
  const violations = titleViolations({ changedPaths, packageFields, title: input.title })
  const commitsPass = runInherited('bun', ['scripts/check-conventional-commits.ts', baseline])
  return commitsPass ? violations : [...violations, 'A branch commit fails the Conventional Commit check (above).']
}
