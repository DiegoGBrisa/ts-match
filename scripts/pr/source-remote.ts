import { currentHeadSha, optionalCommandOutput, PrScriptError, runInherited } from './cli.js'
import { SOURCE_REMOTE } from './forge.js'

/** Adds the Source remote when it is missing; refuses one that points somewhere else. */
export function ensureSourceRemote() {
  const url = optionalCommandOutput('git', ['remote', 'get-url', SOURCE_REMOTE.name])
  if (url === undefined) {
    if (!runInherited('git', ['remote', 'add', SOURCE_REMOTE.name, SOURCE_REMOTE.url])) {
      throw new PrScriptError(`Could not add the ${SOURCE_REMOTE.name} remote (${SOURCE_REMOTE.url}).`)
    }
    console.log(`pr: added git remote ${SOURCE_REMOTE.name} ${SOURCE_REMOTE.url}`)
    return
  }
  if (url !== SOURCE_REMOTE.url) {
    throw new PrScriptError(`git remote ${SOURCE_REMOTE.name} is ${url}, expected ${SOURCE_REMOTE.url}.`)
  }
}

/**
 * Pushes `branch` to the Source remote and makes it the upstream, unless Source already has HEAD.
 * Source pushes the branch on to GitHub. Hooks run; a failed push stops the script.
 */
export function pushBranchToSource(branch: string) {
  ensureSourceRemote()
  const head = currentHeadSha()
  const pushed = optionalCommandOutput('git', ['rev-parse', `refs/remotes/${SOURCE_REMOTE.name}/${branch}`])
  if (pushed === head) {
    return
  }
  if (!runInherited('git', ['push', '--set-upstream', SOURCE_REMOTE.name, branch])) {
    throw new PrScriptError(`git push to ${SOURCE_REMOTE.name} failed. Fix the cause (hooks run on push) and retry.`)
  }
}
