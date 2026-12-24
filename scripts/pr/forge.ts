import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

/**
 * The forge setup in one place (ADR 0005). ts-match lives on GitHub and syncs to TanStack Source
 * with the same PR and issue numbers.
 */

/** The repository on both forges. Every call names it: `src` cannot infer it from a GitHub-only clone. */
export const REPOSITORY = 'OpenWaggle/ts-match'

/**
 * The git remote a PR branch is pushed to. `src pr create` needs the head branch on Source, which
 * then pushes it to GitHub; later pushes go here too, because Source overwrites GitHub's copy.
 */
export const SOURCE_REMOTE = { name: 'source', url: `https://source.tanstack.com/@${REPOSITORY}.git` } as const

/**
 * Which CLI each forge action goes through. `src` handles work items and the PR's own lifecycle,
 * which the forge spike showed reach GitHub; `gh` keeps what GitHub Actions and GitHub reviewers
 * produce (checks, job logs, reruns, review threads, reactions, editing a comment in place).
 * `src` takes gh's commands and flags, so moving an action back to `gh` is a one-word change here.
 */
export const FORGE_ACTIONS = {
  /** `pr comment --body-file`, a new blast-radius or review-evidence comment from `pr:ready`. */
  commentOnPullRequest: 'src',
  /** `pr create --draft`, from `pr:create`. */
  createPullRequest: 'src',
  /** `pr edit --body-file`, the managed blast-radius section of the PR body. */
  editPullRequestBody: 'src',
  /** `pr list --head <branch>`, to refuse a second PR for a branch. */
  listPullRequests: 'src',
  /** `pr ready`, the last step of `pr:ready`. */
  markReady: 'src',
  /** `pr view --json`, to resolve a PR and read its head, draft state and body. */
  viewPullRequest: 'src',
} as const satisfies Record<string, ForgeCli>

export type ForgeCli = 'gh' | 'src'
export type ForgeAction = keyof typeof FORGE_ACTIONS

/** Where the Source installer puts `src` when it is not on PATH. */
const SOURCE_INSTALL_PATH = path.join(homedir(), '.source', 'bin', 'src')

/** The executable for a CLI: `src` from its install path when present, else from PATH. */
export function forgeExecutable(cli: ForgeCli, installed: (file: string) => boolean = existsSync) {
  if (cli === 'gh') {
    return 'gh'
  }
  return installed(SOURCE_INSTALL_PATH) ? SOURCE_INSTALL_PATH : 'src'
}

/** The command line for `action`: its CLI, the arguments, and `-R` naming the repository. */
export function forgeCommand(action: ForgeAction, args: readonly string[]) {
  const cli = FORGE_ACTIONS[action]
  return { args: [...args, '--repo', REPOSITORY], cli, executable: forgeExecutable(cli) }
}

/** A REST path under the repository, for `gh api`. */
export function repositoryPath(suffix: string) {
  return `repos/${REPOSITORY}/${suffix}`
}
