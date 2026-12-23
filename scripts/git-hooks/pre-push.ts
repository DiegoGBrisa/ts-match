/**
 * The pre-push hook (`.husky/pre-push`). git passes one line per ref it is about to update on
 * stdin: `<local ref> <local sha> <remote ref> <remote sha>`. A push that would drop commits from
 * the remote ref rewrites published history: the remote commit is not an ancestor of the pushed
 * one. That is refused, with no prompt and no override, except on an agent's own PR branch under
 * `refs/heads/ow/`, which may be replayed onto a moved `main` (the guardrail only lets that through
 * as a lease push naming the expected remote sha). A push over a remote commit this clone has never
 * fetched is always refused, since the lease needs that sha. Otherwise the hook runs
 * `bun run verify` (static checks and the tests the branch's changes affect). Deleting a remote ref
 * drops all of its commits, so it is refused too, except for an `refs/heads/ow/` branch; a push
 * that only deletes such a branch runs nothing. `verify` checks the working tree and `HEAD`, not
 * the pushed commits: push `HEAD` from a clean tree for its verdict to describe the push.
 */
import { spawnSync } from 'node:child_process'

export interface RefUpdate {
  readonly localRef: string
  readonly localSha: string
  readonly remoteRef: string
  readonly remoteSha: string
}

export interface PushGit {
  /** Whether `sha` names a commit in this clone. */
  readonly commitExists: (sha: string) => boolean
  /** Whether `ancestor` is reachable from `descendant`. */
  readonly isAncestor: (ancestor: string, descendant: string) => boolean
}

export type PrePushPlan =
  | { readonly kind: 'reject'; readonly message: string }
  | { readonly kind: 'skip' }
  | { readonly kind: 'run'; readonly script: 'verify' }

const ZERO_SHA = /^0+$/u
/** The prefix of the PR branches agents push, the only refs a push may rewrite. */
const REWRITABLE_REF_PREFIX = 'refs/heads/ow/'
const REF_UPDATE_FIELDS = 4
/** git's variables in a hook; a linked worktree's absolute GIT_DIR breaks tests that run git elsewhere. */
const GIT_ENVIRONMENT = new Set(['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'])

export function parseRefUpdates(stdin: string) {
  return stdin.split('\n').flatMap((line) => {
    const fields = line.trim().split(/\s+/u)
    if (fields.length !== REF_UPDATE_FIELDS) return []
    const [localRef = '', localSha = '', remoteRef = '', remoteSha = ''] = fields
    const update: RefUpdate = { localRef, localSha, remoteRef, remoteSha }
    return [update]
  })
}

function refList(updates: readonly RefUpdate[]) {
  return updates.map((update) => update.remoteRef).join(', ')
}

/** What the hook does for these ref updates. */
export function planPrePush(updates: readonly RefUpdate[], git: PushGit) {
  const deletions = updates.filter(
    (update) => ZERO_SHA.test(update.localSha) && !update.remoteRef.startsWith(REWRITABLE_REF_PREFIX),
  )
  if (deletions.length > 0) {
    return {
      kind: 'reject',
      message: `pre-push: refusing to delete ${refList(deletions)}: it drops every commit on that ref. Only an ow/* PR branch may be deleted; ask the maintainer for any other.`,
    } satisfies PrePushPlan
  }
  const pushes = updates.filter((update) => !ZERO_SHA.test(update.localSha))
  const published = pushes.filter((update) => !ZERO_SHA.test(update.remoteSha))
  const unknown = published.filter((update) => !git.commitExists(update.remoteSha))
  const rewrites = published.filter(
    (update) => git.commitExists(update.remoteSha) && !git.isAncestor(update.remoteSha, update.localSha),
  )
  const refused = rewrites.filter((update) => !update.remoteRef.startsWith(REWRITABLE_REF_PREFIX))
  if (refused.length > 0) {
    return {
      kind: 'reject',
      message: `pre-push: refusing a force push to ${refList(refused)}: it drops commits from the remote. Push new commits on top instead (merge the base branch, or revert). Only an ow/* PR branch may be replayed onto main.`,
    } satisfies PrePushPlan
  }
  if (unknown.length > 0) {
    return {
      kind: 'reject',
      message: `pre-push: the remote ${refList(unknown)} has commits this clone has not fetched. Fetch and merge them, then push again.`,
    } satisfies PrePushPlan
  }
  if (pushes.length === 0) return { kind: 'skip' } satisfies PrePushPlan
  return { kind: 'run', script: 'verify' } satisfies PrePushPlan
}

/** The real repository at `cwd`. */
export function localPushGit(cwd = process.cwd()) {
  const succeeds = (args: readonly string[]) => spawnSync('git', args, { cwd, stdio: 'ignore' }).status === 0
  return {
    commitExists: (sha) => succeeds(['cat-file', '-e', `${sha}^{commit}`]),
    isAncestor: (ancestor, descendant) => succeeds(['merge-base', '--is-ancestor', ancestor, descendant]),
  } satisfies PushGit
}

/** `bun run <script>` without git's hook variables, through `env -u`. */
export function scriptCommand(script: string) {
  return [...GIT_ENVIRONMENT].flatMap((name) => ['-u', name]).concat(['bun', 'run', script])
}

async function readStdin() {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
  return Buffer.concat(chunks).toString('utf8')
}

async function main() {
  const plan = planPrePush(parseRefUpdates(await readStdin()), localPushGit())
  if (plan.kind === 'reject') {
    console.error(plan.message)
    return 1
  }
  if (plan.kind === 'skip') return 0
  console.log(`pre-push: bun run ${plan.script}`)
  const result = spawnSync('env', scriptCommand(plan.script), { stdio: 'inherit' })
  return result.status ?? 1
}

if (import.meta.main) {
  process.exitCode = await main()
}
