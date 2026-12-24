/**
 * The base ref the no-cheating check compares with: `--base <ref>` when given, else the merge base
 * with origin/main, else origin/main, else HEAD (uncommitted changes only).
 */
import { git } from '../check/repository-files.js'

async function gitOrUndefined(root: string, args: readonly string[]) {
  try {
    return (await git(args, root)).trim() || undefined
  } catch {
    return undefined
  }
}

export function parseBaseArgument(argv: readonly string[]) {
  const index = argv.indexOf('--base')
  if (index < 0) return undefined
  const ref = argv[index + 1]
  if (ref === undefined || ref === '' || ref.startsWith('--')) throw new Error('--base needs a git ref')
  return ref
}

export async function repositoryRoot() {
  return (await gitOrUndefined(process.cwd(), ['rev-parse', '--show-toplevel'])) ?? process.cwd()
}

export async function resolveBase(root: string, requested: string | undefined) {
  if (requested !== undefined) return { base: requested, fallback: false }
  const mergeBase = await gitOrUndefined(root, ['merge-base', 'HEAD', 'origin/main'])
  if (mergeBase !== undefined) return { base: mergeBase, fallback: false }
  const main = await gitOrUndefined(root, ['rev-parse', '--verify', '--quiet', 'origin/main'])
  if (main !== undefined) return { base: main, fallback: false }
  return { base: 'HEAD', fallback: true }
}
