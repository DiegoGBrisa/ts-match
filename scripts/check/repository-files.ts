/**
 * Repository file lists from git, which already knows them: one `git ls-files` call instead of a
 * directory walk that opens every ignored folder.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const GIT_OUTPUT_MAX_BUFFER_BYTES = 64 * 1024 * 1024

export async function git(args: readonly string[], cwd = process.cwd()) {
  const { stdout } = await execFileAsync('git', [...args], { cwd, maxBuffer: GIT_OUTPUT_MAX_BUFFER_BYTES })
  return stdout
}

export function nulSeparated(output: string) {
  return output.split('\0').filter((entry) => entry !== '')
}

/**
 * Tracked and untracked-but-not-ignored files that exist in the working tree, sorted, with `/`
 * separators (git's own form on every platform).
 */
export async function listRepositoryFiles(cwd = process.cwd()) {
  const [present, deleted] = await Promise.all([
    git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], cwd),
    git(['ls-files', '-z', '--deleted'], cwd),
  ])
  const removed = new Set(nulSeparated(deleted))
  return [...new Set(nulSeparated(present))].filter((file) => !removed.has(file)).sort()
}

/**
 * Files that differ from the merge base with `base` (committed, staged, unstaged or untracked),
 * excluding deletions unless `includeDeleted` is set. Throws when there is no merge base.
 */
export async function listChangedFiles(
  base: string,
  cwd = process.cwd(),
  options: { readonly includeDeleted?: boolean } = {},
) {
  const mergeBase = (await git(['merge-base', 'HEAD', base], cwd)).trim()
  const filter = options.includeDeleted === true ? [] : ['--diff-filter=d']
  const [changed, untracked] = await Promise.all([
    git(['diff', '-z', '--name-only', ...filter, '--no-renames', mergeBase], cwd),
    git(['ls-files', '-z', '--others', '--exclude-standard'], cwd),
  ])
  return [...new Set([...nulSeparated(changed), ...nulSeparated(untracked)])].sort()
}
