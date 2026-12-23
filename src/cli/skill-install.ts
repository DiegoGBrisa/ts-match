import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'

export type SkillTargetPreset = 'agents' | 'claude' | 'cursor' | 'all'
export type InstallMode = 'copy' | 'symlink'

export interface ParsedInstallArgs {
  readonly ok: true
  readonly target: string
  readonly mode: InstallMode
  readonly explicitTarget: boolean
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
const TARGET_PREFIX = '--target='

function hasOwnStringKey<T extends object>(record: T, key: string): key is Extract<keyof T, string> {
  return Object.prototype.hasOwnProperty.call(record, key)
}

export function parseInstallArgs(args: readonly string[]): ParsedInstallArgs | ParsedInstallError {
  let target = 'agents'
  let explicitTarget = false
  let mode: InstallMode = 'copy'

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index]
    if (token === undefined) continue

    if (token === '--copy') {
      mode = 'copy'
      continue
    }
    if (token === '--symlink') {
      mode = 'symlink'
      continue
    }
    if (token === '--target' || token === '-t') {
      const next = args[index + 1]
      if (!next || next.startsWith('-')) {
        return { ok: false, message: 'Missing value for --target. Use agents, claude, cursor, all, or a directory.' }
      }
      target = next
      explicitTarget = true
      index += 1
      continue
    }
    if (token.startsWith(TARGET_PREFIX)) {
      const value = token.slice(TARGET_PREFIX.length)
      if (!value) {
        return { ok: false, message: 'Missing value for --target=. Use agents, claude, cursor, all, or a directory.' }
      }
      target = value
      explicitTarget = true
      continue
    }
    return { ok: false, message: `Unknown option for "skill install": ${token}` }
  }

  return { ok: true, target, mode, explicitTarget }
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
  return rel === '' || (!rel.startsWith('..') && rel !== '..' && !isAbsolute(rel))
}

function assertSafeDestination(cwd: string, sourceDir: string, destination: string) {
  const normalizedDest = resolve(destination)
  const normalizedSource = resolve(sourceDir)
  const normalizedCwd = resolve(cwd)
  const filesystemRoot = resolve('/')

  if (normalizedDest === filesystemRoot || normalizedDest === normalizedCwd) {
    throw new Error(`Refusing to overwrite unsafe skill destination: ${normalizedDest}`)
  }
  if (isInsideOrSamePath(normalizedSource, normalizedDest) || isInsideOrSamePath(normalizedDest, normalizedSource)) {
    throw new Error(`Refusing to install skill into its own source tree: ${normalizedDest}`)
  }
}

function removeExistingTarget(destination: string) {
  try {
    lstatSync(destination)
  } catch {
    return
  }
  rmSync(destination, { recursive: true, force: true })
}

export function installSkillDirectory(
  sourceDir: string,
  cwd: string,
  parsed: ParsedInstallArgs,
  platform: NodeJS.Platform,
): InstallSkillResult {
  const destinations = resolveInstallDestinations(cwd, parsed.target)
  for (const destination of destinations) {
    assertSafeDestination(cwd, sourceDir, destination)
    mkdirSync(dirname(destination), { recursive: true })
    removeExistingTarget(destination)
    if (parsed.mode === 'symlink') {
      const symlinkType = platform === 'win32' ? 'junction' : 'dir'
      symlinkSync(sourceDir, destination, symlinkType)
    } else {
      cpSync(sourceDir, destination, { recursive: true })
    }
  }

  const claudeHint = !parsed.explicitTarget && existsSync(join(cwd, '.claude'))
  return { mode: parsed.mode, installedPaths: destinations, claudeHint }
}
