import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolvePackageRoot, resolveSkillDirectory, runCli } from '../index.js'

const REPO_ROOT = process.cwd()
const tempDirs: string[] = []

function createTempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function captureCli(
  argv: readonly string[],
  cwd: string,
  options?: { packageRoot?: string; platform?: NodeJS.Platform },
) {
  let stdout = ''
  let stderr = ''
  const result = runCli(argv, {
    cwd,
    packageRoot: options?.packageRoot ?? REPO_ROOT,
    ...(options?.platform !== undefined ? { platform: options.platform } : {}),
    stdout: (text) => {
      stdout += text
    },
    stderr: (text) => {
      stderr += text
    },
  })
  return { exitCode: result.exitCode, stdout, stderr }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('ts-match CLI', () => {
  it('prints usage for help flags and empty args', () => {
    const cwd = createTempDir('ts-match-cli-help-')
    for (const args of [[], ['--help'], ['-h'], ['help'], ['skill'], ['skill', '--help']]) {
      const result = captureCli(args, cwd)
      expect(result.exitCode).toBe(0)
      expect(result.stdout).toContain('ts-match skill install')
      expect(result.stderr).toBe('')
    }
  })

  it('rejects unknown commands and subcommands', () => {
    const cwd = createTempDir('ts-match-cli-unknown-')
    const unknownTop = captureCli(['nope'], cwd)
    expect(unknownTop.exitCode).toBe(1)
    expect(unknownTop.stderr).toContain('Unknown command: nope')

    const unknownSkill = captureCli(['skill', 'nope'], cwd)
    expect(unknownSkill.exitCode).toBe(1)
    expect(unknownSkill.stderr).toContain('Unknown "skill" subcommand: nope')
  })

  it('prints the resolved SKILL.md path and rejects extra arguments', () => {
    const cwd = createTempDir('ts-match-cli-path-')
    const ok = captureCli(['skill', 'path'], cwd)
    expect(ok.exitCode).toBe(0)
    expect(ok.stdout.trim()).toBe(join(REPO_ROOT, 'skills', 'ts-match', 'SKILL.md'))

    const bad = captureCli(['skill', 'path', 'extra'], cwd)
    expect(bad.exitCode).toBe(1)
    expect(bad.stderr).toContain('Unexpected argument')
  })

  it('prints SKILL.md, individual reference topics, and --all', () => {
    const cwd = createTempDir('ts-match-cli-print-')
    const core = captureCli(['skill', 'print'], cwd)
    expect(core.exitCode).toBe(0)
    expect(core.stdout).toContain('# ts-match usage skill')

    const patterns = captureCli(['skill', 'print', 'patterns'], cwd)
    expect(patterns.exitCode).toBe(0)
    expect(patterns.stdout).toContain('# Pattern helpers & structural matching reference')

    const matchByRef = captureCli(['skill', 'print', 'match-by'], cwd)
    expect(matchByRef.exitCode).toBe(0)
    expect(matchByRef.stdout).toContain('# `matchBy` & compiled discriminant dispatch reference')

    const promisesRef = captureCli(['skill', 'print', 'promises-and-errors'], cwd)
    expect(promisesRef.exitCode).toBe(0)
    expect(promisesRef.stdout).toContain('# Promises, boundary assertions, errors, and ESLint plugin reference')

    const all = captureCli(['skill', 'print', '--all'], cwd)
    expect(all.exitCode).toBe(0)
    expect(all.stdout).toContain('# ts-match usage skill')
    expect(all.stdout).toContain('# Pattern helpers & structural matching reference')
    expect(all.stdout).toContain('# Promises, boundary assertions, errors, and ESLint plugin reference')

    const unknownTopic = captureCli(['skill', 'print', 'invalid'], cwd)
    expect(unknownTopic.exitCode).toBe(1)
    expect(unknownTopic.stderr).toContain('Unknown skill topic')

    const extraArg = captureCli(['skill', 'print', 'patterns', 'extra'], cwd)
    expect(extraArg.exitCode).toBe(1)
    expect(extraArg.stderr).toContain('Unexpected argument')
  })

  it('installs the skill directory via copy by default and stays idempotent on reinstall', () => {
    const cwd = createTempDir('ts-match-cli-install-')
    const first = captureCli(['skill', 'install'], cwd)
    expect(first.exitCode).toBe(0)
    expect(first.stdout).toContain('Installed ts-match skill')

    const installedSkill = join(cwd, '.agents', 'skills', 'ts-match', 'SKILL.md')
    const installedRef = join(cwd, '.agents', 'skills', 'ts-match', 'references', 'patterns.md')
    expect(existsSync(installedSkill)).toBe(true)
    expect(existsSync(installedRef)).toBe(true)
    expect(lstatSync(join(cwd, '.agents', 'skills', 'ts-match')).isSymbolicLink()).toBe(false)

    writeFileSync(installedSkill, 'stale')
    const second = captureCli(['skill', 'install', '--copy'], cwd)
    expect(second.exitCode).toBe(0)
    expect(readFileSync(installedSkill, 'utf8')).toContain('# ts-match usage skill')
  })

  it('supports target presets, custom paths, claude detection tip, and symlinks', () => {
    const cwd = createTempDir('ts-match-cli-targets-')
    mkdirSync(join(cwd, '.claude'))

    const withTip = captureCli(['skill', 'install'], cwd)
    expect(withTip.exitCode).toBe(0)
    expect(withTip.stdout).toContain('Tip: detected .claude/')

    const claudeResult = captureCli(['skill', 'install', '--target', 'claude', '--symlink'], cwd)
    expect(claudeResult.exitCode).toBe(0)
    expect(claudeResult.stdout).toContain('Linked ts-match skill')
    expect(lstatSync(join(cwd, '.claude', 'skills', 'ts-match')).isSymbolicLink()).toBe(true)

    const allResult = captureCli(['skill', 'install', '--target=all'], cwd)
    expect(allResult.exitCode).toBe(0)
    expect(existsSync(join(cwd, '.agents', 'skills', 'ts-match', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(cwd, '.claude', 'skills', 'ts-match', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(cwd, '.cursor', 'skills', 'ts-match', 'SKILL.md'))).toBe(true)

    const customDir = captureCli(['skill', 'install', '-t', 'custom-skills'], cwd)
    expect(customDir.exitCode).toBe(0)
    expect(existsSync(join(cwd, 'custom-skills', 'ts-match', 'SKILL.md'))).toBe(true)

    const customNamed = captureCli(['skill', 'install', '--target=direct/ts-match'], cwd)
    expect(customNamed.exitCode).toBe(0)
    expect(existsSync(join(cwd, 'direct', 'ts-match', 'SKILL.md'))).toBe(true)
  })

  it('rejects invalid install options and unsafe install destinations', () => {
    const cwd = createTempDir('ts-match-cli-errors-')
    expect(captureCli(['skill', 'install', '--target'], cwd).exitCode).toBe(1)
    expect(captureCli(['skill', 'install', '--target='], cwd).exitCode).toBe(1)
    expect(captureCli(['skill', 'install', '--bogus'], cwd).exitCode).toBe(1)

    const unsafeSource = captureCli(['skill', 'install', '--target', 'skills/ts-match'], REPO_ROOT)
    expect(unsafeSource.exitCode).toBe(1)
    expect(unsafeSource.stderr).toContain('Refusing to install skill into its own source tree')

    const unsafeRoot = captureCli(['skill', 'install', '--target', cwd], cwd)
    expect(unsafeRoot.exitCode).toBe(0)
    expect(existsSync(join(cwd, 'ts-match', 'SKILL.md'))).toBe(true)

    const namedRoot = join(cwd, 'ts-match')
    const unsafeSameCwd = captureCli(['skill', 'install', '--target', '.'], namedRoot)
    expect(unsafeSameCwd.exitCode).toBe(1)
    expect(unsafeSameCwd.stderr).toContain('Refusing to overwrite unsafe skill destination')
  })

  it('resolves package root from entryScriptPath, cwd, node_modules, and errors when absent', () => {
    expect(resolvePackageRoot({ entryScriptPath: join(REPO_ROOT, 'src', 'cli', 'bin.ts') })).toBe(resolve(REPO_ROOT))
    expect(resolveSkillDirectory({ cwd: REPO_ROOT, entryScriptPath: '/nonexistent/script.js' })).toBe(
      join(resolve(REPO_ROOT), 'skills', 'ts-match'),
    )

    const fakeWorkspace = createTempDir('ts-match-cli-nm-')
    const fakePkg = join(fakeWorkspace, 'node_modules', '@openwaggle', 'ts-match')
    mkdirSync(join(fakePkg, 'skills', 'ts-match'), { recursive: true })
    writeFileSync(join(fakePkg, 'package.json'), JSON.stringify({ name: '@openwaggle/ts-match' }))
    writeFileSync(join(fakePkg, 'skills', 'ts-match', 'SKILL.md'), '# test\n')
    expect(resolvePackageRoot({ cwd: fakeWorkspace, entryScriptPath: '/nonexistent/script.js' })).toBe(
      realpathSync(fakePkg),
    )

    const emptyDir = createTempDir('ts-match-cli-empty-')
    expect(() => resolvePackageRoot({ cwd: emptyDir, entryScriptPath: '/nonexistent/script.js' })).toThrow(
      'Could not locate',
    )
  })
})
