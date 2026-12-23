import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export type SkillTargetPreset = 'agents' | 'claude' | 'cursor' | 'all'
export type InstallMode = 'copy' | 'symlink'

export interface ParsedInstallArgs {
  readonly ok: true
  readonly help: false
  readonly target: string
  readonly mode: InstallMode
  readonly explicitTarget: boolean
  readonly force: boolean
}

export interface ParsedInstallHelp {
  readonly ok: true
  readonly help: true
}

export interface ParsedInstallError {
  readonly ok: false
  readonly message: string
}

export interface InstallSkillResult {
  readonly mode: InstallMode
  readonly installedPaths: readonly string[]
  readonly claudeHint: boolean
}

const TARGET_PRESET_DIRS: Readonly<Record<Exclude<SkillTargetPreset, 'all'>, string>> = {
  agents: join('.agents', 'skills', 'ts-match'),
  claude: join('.claude', 'skills', 'ts-match'),
  cursor: join('.cursor', 'skills', 'ts-match'),
}

const ALL_TARGET_PRESETS: readonly Exclude<SkillTargetPreset, 'all'>[] = ['agents', 'claude', 'cursor']
const SKILL_DIR_NAME = 'ts-match'
const TARGET_LONG_PREFIX = '--target='
const TARGET_SHORT_PREFIX = '-t='

function hasOwnStringKey<T extends object>(record: T, key: string): key is Extract<keyof T, string> {
  return Object.prototype.hasOwnProperty.call(record, key)
}

function parseTargetOptionValue(token: string) {
  if (token.startsWith(TARGET_LONG_PREFIX)) return token.slice(TARGET_LONG_PREFIX.length)
  if (token.startsWith(TARGET_SHORT_PREFIX)) return token.slice(TARGET_SHORT_PREFIX.length)
  return undefined
}

function parseTargetValue(args: readonly string[], index: number, token: string) {
  if (token === '--target' || token === '-t') {
    const next = args[index + 1]
    if (!next || next.startsWith('-')) {
      return {
        matched: true as const,
        error: 'Missing value for --target. Use agents, claude, cursor, all, or a directory.',
      }
    }
    return { matched: true as const, value: next, consumeNext: true }
  }

  const inlineTarget = parseTargetOptionValue(token)
  if (inlineTarget === undefined) return { matched: false as const }
  if (!inlineTarget) {
    return {
      matched: true as const,
      error: 'Missing value for --target=. Use agents, claude, cursor, all, or a directory.',
    }
  }
  return { matched: true as const, value: inlineTarget, consumeNext: false }
}

function nextInstallMode(current: InstallMode | undefined, token: string) {
  if (token !== '--copy' && token !== '--symlink') return undefined
  const requested: InstallMode = token === '--symlink' ? 'symlink' : 'copy'
  if (current !== undefined && current !== requested) {
    return { error: 'Cannot combine --copy and --symlink.' } as const
  }
  return { mode: requested } as const
}

export function parseInstallArgs(args: readonly string[]): ParsedInstallArgs | ParsedInstallHelp | ParsedInstallError {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    return { ok: true, help: true }
  }

  let target = 'agents'
  let explicitTarget = false
  let mode: InstallMode | undefined
  let force = false

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index]
    if (token === undefined) continue
    if (token === '--force' || token === '-f') {
      force = true
      continue
    }
    const modeUpdate = nextInstallMode(mode, token)
    if (modeUpdate) {
      if ('error' in modeUpdate) return { ok: false, message: modeUpdate.error }
      mode = modeUpdate.mode
      continue
    }
    const parsedTarget = parseTargetValue(args, index, token)
    if (parsedTarget.matched) {
      if ('error' in parsedTarget && parsedTarget.error !== undefined) return { ok: false, message: parsedTarget.error }
      target = parsedTarget.value
      explicitTarget = true
      if (parsedTarget.consumeNext) index += 1
      continue
    }
    return { ok: false, message: `Unknown option for "skill install": ${token}` }
  }

  return { ok: true, help: false, target, mode: mode ?? 'copy', explicitTarget, force }
}

export function resolveInstallDestinations(cwd: string, target: string): readonly string[] {
  if (target === 'all') {
    return ALL_TARGET_PRESETS.map((preset) => resolve(cwd, TARGET_PRESET_DIRS[preset]))
  }
  if (hasOwnStringKey(TARGET_PRESET_DIRS, target)) {
    return [resolve(cwd, TARGET_PRESET_DIRS[target])]
  }
  const resolved = resolve(cwd, target)
  return basename(resolved) === SKILL_DIR_NAME ? [resolved] : [join(resolved, SKILL_DIR_NAME)]
}

function isInsideOrSamePath(parent: string, child: string) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function resolveCanonicalPath(targetPath: string) {
  let current = resolve(targetPath)
  const missingSegments: string[] = []

  while (!existsSync(current)) {
    const parent = dirname(current)
    if (parent === current) break
    missingSegments.unshift(basename(current))
    current = parent
  }

  const realBase = existsSync(current) ? realpathSync(current) : current
  return join(realBase, ...missingSegments)
}

function readLstat(targetPath: string) {
  try {
    return lstatSync(targetPath)
  } catch {
    return undefined
  }
}

function resolveDestinationForSafetyCheck(destination: string) {
  const stats = readLstat(destination)
  if (stats?.isSymbolicLink()) {
    return join(resolveCanonicalPath(dirname(destination)), basename(destination))
  }
  return resolveCanonicalPath(destination)
}

function assertSafeDestination(cwd: string, realSource: string, destination: string) {
  const realCwd = resolveCanonicalPath(cwd)
  const realDest = resolveDestinationForSafetyCheck(destination)

  if (dirname(realDest) === realDest || isInsideOrSamePath(realDest, realCwd)) {
    throw new Error(`Refusing to overwrite unsafe skill destination: ${realDest}`)
  }
  if (isInsideOrSamePath(realSource, realDest) || isInsideOrSamePath(realDest, realSource)) {
    throw new Error(`Refusing to install skill into its own source tree: ${realDest}`)
  }
}

function isSafeInstalledSkillDirectory(directory: string) {
  const entries = readdirSync(directory)
  if (entries.length === 0) return true
  if (existsSync(join(directory, '.git')) || existsSync(join(directory, 'package.json'))) return false
  return existsSync(join(directory, 'SKILL.md'))
}

function assertSafeSymlinkOverwrite(destination: string, force: boolean) {
  if (force || !existsSync(destination)) return
  const targetRealPath = realpathSync(destination)
  const targetStats = lstatSync(targetRealPath)
  if (!targetStats.isDirectory() || !isSafeInstalledSkillDirectory(targetRealPath)) {
    throw new Error(
      `Refusing to overwrite existing symlink to non-skill target at ${destination}. Pass --force to replace it.`,
    )
  }
}

function assertAncestorsAreDirectories(destination: string) {
  let current = resolve(dirname(destination))
  let previous = ''
  while (current !== previous) {
    const lstat = readLstat(current)
    if (lstat) {
      let resolvedStats: ReturnType<typeof statSync> | undefined
      try {
        resolvedStats = statSync(current)
      } catch {
        resolvedStats = undefined
      }
      if (!resolvedStats?.isDirectory()) {
        throw new Error(`Cannot install skill because parent path is not a directory: ${current}`)
      }
      return
    }
    previous = current
    current = dirname(current)
  }
}

function assertSafeOverwrite(destination: string, force: boolean) {
  assertAncestorsAreDirectories(destination)
  const stats = readLstat(destination)
  if (!stats) return

  if (stats.isSymbolicLink()) {
    assertSafeSymlinkOverwrite(destination, force)
    return
  }
  if (!stats.isDirectory()) {
    if (!force) {
      throw new Error(`Refusing to overwrite existing file at ${destination}. Pass --force to replace it.`)
    }
    return
  }
  if (!force && !isSafeInstalledSkillDirectory(destination)) {
    throw new Error(`Refusing to overwrite existing non-skill directory at ${destination}. Pass --force to replace it.`)
  }
}

function removeExistingTarget(destination: string) {
  const stats = readLstat(destination)
  if (!stats) return
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    rmSync(destination, { force: true })
    return
  }
  rmSync(destination, { recursive: true, force: true })
}

function isExistingDirectory(targetPath: string) {
  try {
    return statSync(targetPath).isDirectory()
  } catch {
    return false
  }
}

export function installSkillDirectory(
  sourceDir: string,
  cwd: string,
  parsed: ParsedInstallArgs,
  platform: NodeJS.Platform,
): InstallSkillResult {
  const realSource = realpathSync(sourceDir)
  const destinations = resolveInstallDestinations(cwd, parsed.target)

  for (const destination of destinations) {
    assertSafeDestination(cwd, realSource, destination)
    assertSafeOverwrite(destination, parsed.force)
  }

  for (const destination of destinations) {
    mkdirSync(dirname(destination), { recursive: true })
    removeExistingTarget(destination)
    if (parsed.mode === 'symlink') {
      const symlinkType = platform === 'win32' ? 'junction' : 'dir'
      symlinkSync(realSource, destination, symlinkType)
    } else {
      cpSync(realSource, destination, { recursive: true, dereference: true })
    }
  }

  const claudeHint =
    !parsed.explicitTarget &&
    isExistingDirectory(join(cwd, '.claude')) &&
    !existsSync(join(cwd, TARGET_PRESET_DIRS.claude))
  return { mode: parsed.mode, installedPaths: destinations, claudeHint }
}
