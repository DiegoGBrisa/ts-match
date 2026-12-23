import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { installSkillDirectory, parseInstallArgs } from './skill-install.js'

const PACKAGE_NAME = '@openwaggle/ts-match'
const SKILL_RELATIVE_DIR = join('skills', 'ts-match')
const SKILL_ENTRY_FILE = 'SKILL.md'
const MAX_ANCESTOR_STEPS = 20

const REFERENCE_FILES: Readonly<Record<string, string>> = {
  patterns: join('references', 'patterns.md'),
  'match-by': join('references', 'match-by.md'),
  'promises-and-errors': join('references', 'promises-and-errors.md'),
}

const USAGE_TEXT = [
  'ts-match CLI — install or inspect the version-matched @openwaggle/ts-match agent skill',
  '',
  'Usage:',
  '  ts-match skill install [--target agents|claude|cursor|all|<dir>] [--copy|--symlink] [--force]',
  '  ts-match skill print [patterns|match-by|promises-and-errors|--all]',
  '  ts-match skill path',
  '  ts-match --help',
  '',
  'Examples:',
  '  pnpm exec ts-match skill install',
  '  pnpm exec ts-match skill install --target claude --symlink',
  '  pnpm exec ts-match skill print',
].join('\n')

export interface CliOptions {
  readonly cwd?: string
  readonly packageRoot?: string
  readonly entryScriptPath?: string
  readonly platform?: NodeJS.Platform
  readonly stdout?: (text: string) => void
  readonly stderr?: (text: string) => void
}

export interface CliResult {
  readonly exitCode: number
}

function isTsMatchPackageRoot(directory: string) {
  const packageJsonPath = join(directory, 'package.json')
  const skillPath = join(directory, SKILL_RELATIVE_DIR, SKILL_ENTRY_FILE)
  if (!existsSync(packageJsonPath) || !existsSync(skillPath)) return false

  try {
    const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
    return typeof parsed === 'object' && parsed !== null && 'name' in parsed && parsed.name === PACKAGE_NAME
  } catch {
    return false
  }
}

function walkUpForPackageRoot(startDirectory: string) {
  let current = resolve(startDirectory)
  for (let step = 0; step < MAX_ANCESTOR_STEPS; step += 1) {
    if (isTsMatchPackageRoot(current)) return current
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return undefined
}

function walkUpForNodeModulesPackage(startDirectory: string) {
  let current = resolve(startDirectory)
  for (let step = 0; step < MAX_ANCESTOR_STEPS; step += 1) {
    const candidate = join(current, 'node_modules', '@openwaggle', 'ts-match')
    if (isTsMatchPackageRoot(candidate)) return safeRealpath(candidate)
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return undefined
}

function safeRealpath(targetPath: string) {
  try {
    return realpathSync(targetPath)
  } catch {
    return resolve(targetPath)
  }
}

/**
 * Resolves the root directory of the installed `@openwaggle/ts-match` package.
 */
export function resolvePackageRoot(options: Pick<CliOptions, 'cwd' | 'packageRoot' | 'entryScriptPath'> = {}): string {
  if (options.packageRoot !== undefined) {
    const explicitRoot = safeRealpath(options.packageRoot)
    if (existsSync(join(explicitRoot, SKILL_RELATIVE_DIR, SKILL_ENTRY_FILE))) return explicitRoot
    throw new Error(`Invalid @openwaggle/ts-match package root: ${explicitRoot}`)
  }

  const entryScript = options.entryScriptPath ?? process.argv[1]
  if (entryScript) {
    const fromScript = walkUpForPackageRoot(dirname(safeRealpath(entryScript)))
    if (fromScript) return fromScript
  }

  const cwd = safeRealpath(options.cwd ?? process.cwd())
  const fromCwd = walkUpForPackageRoot(cwd)
  if (fromCwd) return fromCwd

  const fromNodeModules = walkUpForNodeModulesPackage(cwd)
  if (fromNodeModules) return fromNodeModules

  throw new Error('Could not locate the installed @openwaggle/ts-match package skill directory.')
}

/**
 * Resolves the canonical `skills/ts-match` directory inside the installed package.
 */
export function resolveSkillDirectory(
  options: Pick<CliOptions, 'cwd' | 'packageRoot' | 'entryScriptPath'> = {},
): string {
  return join(resolvePackageRoot(options), SKILL_RELATIVE_DIR)
}

function isHelpFlag(token: string | undefined) {
  return token === '--help' || token === '-h'
}

function isHelpCommand(token: string | undefined) {
  return isHelpFlag(token) || token === 'help'
}

function handleSkillPrint(
  skillDir: string,
  args: readonly string[],
  stdout: (text: string) => void,
  stderr: (text: string) => void,
) {
  const [topic, extra] = args
  if (args.length === 1 && isHelpFlag(topic)) {
    stdout(`${USAGE_TEXT}\n`)
    return { exitCode: 0 }
  }
  if (extra !== undefined) {
    stderr(`Unexpected argument for "skill print": ${extra}\n`)
    return { exitCode: 1 }
  }

  const entryFile = join(skillDir, SKILL_ENTRY_FILE)
  if (topic === undefined) {
    stdout(readFileSync(entryFile, 'utf8'))
    return { exitCode: 0 }
  }

  if (topic === '--all') {
    const parts = [readFileSync(entryFile, 'utf8').trimEnd()]
    for (const relativeRef of Object.values(REFERENCE_FILES)) {
      parts.push(readFileSync(join(skillDir, relativeRef), 'utf8').trimEnd())
    }
    stdout(`${parts.join('\n\n---\n\n')}\n`)
    return { exitCode: 0 }
  }

  if (Object.prototype.hasOwnProperty.call(REFERENCE_FILES, topic)) {
    const relativeRef = REFERENCE_FILES[topic]
    if (relativeRef) {
      stdout(readFileSync(join(skillDir, relativeRef), 'utf8'))
      return { exitCode: 0 }
    }
  }

  const validTopics = Object.keys(REFERENCE_FILES).join(', ')
  stderr(`Unknown skill topic "${topic}". Available topics: ${validTopics}, or --all.\n`)
  return { exitCode: 1 }
}

function handleSkillInstall(
  skillDir: string,
  cwd: string,
  args: readonly string[],
  platform: NodeJS.Platform,
  stdout: (text: string) => void,
  stderr: (text: string) => void,
) {
  const parsed = parseInstallArgs(args)
  if (!parsed.ok) {
    stderr(`${parsed.message}\n`)
    return { exitCode: 1 }
  }
  if (parsed.help) {
    stdout(`${USAGE_TEXT}\n`)
    return { exitCode: 0 }
  }

  const result = installSkillDirectory(skillDir, cwd, parsed, platform)
  const verb = result.mode === 'symlink' ? 'Linked' : 'Installed'
  for (const installedPath of result.installedPaths) {
    const displayPath = relative(cwd, installedPath) || installedPath
    stdout(`${verb} ts-match skill at ${displayPath}\n`)
  }
  if (result.claudeHint) {
    stdout('Tip: detected .claude/ — run with --target claude (or --target all) to install there too.\n')
  }
  return { exitCode: 0 }
}

function isSingleHelpFlag(args: readonly string[]) {
  return args.length === 1 && isHelpFlag(args[0])
}

function handleSkillPath(
  args: readonly string[],
  options: CliOptions,
  stdout: (text: string) => void,
  stderr: (text: string) => void,
) {
  if (args.length > 0) {
    stderr(`Unexpected argument for "skill path": ${args[0] ?? ''}\n`)
    return { exitCode: 1 }
  }
  stdout(`${join(resolveSkillDirectory(options), SKILL_ENTRY_FILE)}\n`)
  return { exitCode: 0 }
}

function handleSkillCommand(
  args: readonly string[],
  options: CliOptions,
  stdout: (text: string) => void,
  stderr: (text: string) => void,
) {
  const [subcommand, ...rest] = args
  if (!subcommand || isHelpCommand(subcommand)) {
    stdout(`${USAGE_TEXT}\n`)
    return { exitCode: 0 }
  }

  if (subcommand === 'path' || subcommand === 'print' || subcommand === 'install') {
    if (isSingleHelpFlag(rest)) {
      stdout(`${USAGE_TEXT}\n`)
      return { exitCode: 0 }
    }
    if (subcommand === 'path') return handleSkillPath(rest, options, stdout, stderr)
    if (subcommand === 'print') return handleSkillPrint(resolveSkillDirectory(options), rest, stdout, stderr)
    const cwd = resolve(options.cwd ?? process.cwd())
    const platform = options.platform ?? process.platform
    return handleSkillInstall(resolveSkillDirectory(options), cwd, rest, platform, stdout, stderr)
  }

  stderr(`Unknown "skill" subcommand: ${subcommand}\n\n${USAGE_TEXT}\n`)
  return { exitCode: 1 }
}

/**
 * Executes the `@openwaggle/ts-match` CLI command without mutating global process state.
 */
export function runCli(argv: readonly string[], options: CliOptions = {}): CliResult {
  const stdout = options.stdout ?? ((text: string) => process.stdout.write(text))
  const stderr = options.stderr ?? ((text: string) => process.stderr.write(text))
  const [command, ...rest] = argv

  if (!command || isHelpCommand(command)) {
    stdout(`${USAGE_TEXT}\n`)
    return { exitCode: 0 }
  }

  if (command === 'skill') {
    try {
      return handleSkillCommand(rest, options, stdout, stderr)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      stderr(`${message}\n`)
      return { exitCode: 1 }
    }
  }

  stderr(`Unknown command: ${command}\n\n${USAGE_TEXT}\n`)
  return { exitCode: 1 }
}
