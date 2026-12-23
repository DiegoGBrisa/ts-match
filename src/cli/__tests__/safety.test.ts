import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolvePackageRoot, runCli } from '../index.js'

const REPO_ROOT = process.cwd()
const tempDirs: string[] = []

function createTempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function captureCli(argv: readonly string[], cwd: string, packageRoot = REPO_ROOT) {
  let stdout = ''
  let stderr = ''
  const result = runCli(argv, {
    cwd,
    packageRoot,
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

describe('ts-match CLI safety and edge cases', () => {
  it('blocks symlink bypasses pointing to the source skill tree', () => {
    const workspace = createTempDir('ts-match-cli-symlink-src-')
    const fakePkg = join(workspace, 'pkg')
    mkdirSync(join(fakePkg, 'skills', 'ts-match'), { recursive: true })
    writeFileSync(join(fakePkg, 'package.json'), JSON.stringify({ name: '@openwaggle/ts-match' }))
    writeFileSync(join(fakePkg, 'skills', 'ts-match', 'SKILL.md'), '# original\n')

    const linkedSkills = join(workspace, 'linked-skills')
    symlinkSync(join(fakePkg, 'skills'), linkedSkills, 'dir')

    const res = captureCli(['skill', 'install', '--target', 'linked-skills'], workspace, fakePkg)
    expect(res.exitCode).toBe(1)
    expect(res.stderr).toContain('Refusing to install skill into its own source tree')
    expect(readFileSync(join(fakePkg, 'skills', 'ts-match', 'SKILL.md'), 'utf8')).toBe('# original\n')
  })

  it('refuses to delete cwd ancestor directories named ts-match', () => {
    const root = createTempDir('ts-match-cli-ancestor-')
    const repoDir = join(root, 'ts-match')
    const nestedApp = join(repoDir, 'packages', 'app')
    mkdirSync(nestedApp, { recursive: true })

    const res = captureCli(['skill', 'install', '--target', '../..'], nestedApp)
    expect(res.exitCode).toBe(1)
    expect(res.stderr).toContain('Refusing to overwrite unsafe skill destination')
    expect(existsSync(nestedApp)).toBe(true)
  })

  it('refuses to overwrite non-skill directories or files unless --force is passed', () => {
    const cwd = createTempDir('ts-match-cli-overwrite-')
    const existingPkg = join(cwd, 'packages', 'ts-match')
    mkdirSync(existingPkg, { recursive: true })
    writeFileSync(join(existingPkg, 'package.json'), '{"name":"unrelated"}\n')

    const refused = captureCli(['skill', 'install', '--target', 'packages'], cwd)
    expect(refused.exitCode).toBe(1)
    expect(refused.stderr).toContain('Refusing to overwrite existing non-skill directory')
    expect(existsSync(join(existingPkg, 'package.json'))).toBe(true)

    const forced = captureCli(['skill', 'install', '--target', 'packages', '--force'], cwd)
    expect(forced.exitCode).toBe(0)
    expect(existsSync(join(existingPkg, 'SKILL.md'))).toBe(true)

    const fileTarget = join(cwd, 'existing-file', 'ts-match')
    mkdirSync(join(cwd, 'existing-file'), { recursive: true })
    writeFileSync(fileTarget, 'not a dir')
    const refusedFile = captureCli(['skill', 'install', '--target', 'existing-file'], cwd)
    expect(refusedFile.exitCode).toBe(1)
    expect(refusedFile.stderr).toContain('Refusing to overwrite existing file')

    const forcedFile = captureCli(['skill', 'install', '-t=existing-file', '-f'], cwd)
    expect(forcedFile.exitCode).toBe(0)
    expect(existsSync(join(fileTarget, 'SKILL.md'))).toBe(true)
  })

  it('handles broken symlinks, ..hidden directories, conflicting flags, and subcommand --help', () => {
    const cwd = createTempDir('ts-match-cli-misc-')
    mkdirSync(join(cwd, '.agents', 'skills'), { recursive: true })
    symlinkSync(join(cwd, 'nonexistent-target'), join(cwd, '.agents', 'skills', 'ts-match'), 'dir')

    const replaced = captureCli(['skill', 'install'], cwd)
    expect(replaced.exitCode).toBe(0)
    expect(lstatSync(join(cwd, '.agents', 'skills', 'ts-match')).isSymbolicLink()).toBe(false)

    const dotdotDir = captureCli(['skill', 'install', '--target', '..hidden'], cwd)
    expect(dotdotDir.exitCode).toBe(0)
    expect(existsSync(join(cwd, '..hidden', 'ts-match', 'SKILL.md'))).toBe(true)

    const conflict = captureCli(['skill', 'install', '--copy', '--symlink'], cwd)
    expect(conflict.exitCode).toBe(1)
    expect(conflict.stderr).toContain('Cannot combine --copy and --symlink')

    for (const args of [
      ['skill', 'install', '--help'],
      ['skill', 'print', '--help'],
      ['skill', 'path', '--help'],
    ]) {
      const help = captureCli(args, cwd)
      expect(help.exitCode).toBe(0)
      expect(help.stdout).toContain('ts-match skill install')
    }
  })

  it('suppresses claude tip when .claude skill is already installed and resolves hoisted node_modules', () => {
    const cwd = createTempDir('ts-match-cli-hoisted-')
    mkdirSync(join(cwd, '.claude', 'skills', 'ts-match'), { recursive: true })
    const res = captureCli(['skill', 'install'], cwd)
    expect(res.exitCode).toBe(0)
    expect(res.stdout).not.toContain('Tip: detected .claude/')

    const fakePkg = join(cwd, 'node_modules', '@openwaggle', 'ts-match')
    const nestedApp = join(cwd, 'apps', 'web')
    mkdirSync(join(fakePkg, 'skills', 'ts-match'), { recursive: true })
    mkdirSync(nestedApp, { recursive: true })
    writeFileSync(join(fakePkg, 'package.json'), JSON.stringify({ name: '@openwaggle/ts-match' }))
    writeFileSync(join(fakePkg, 'skills', 'ts-match', 'SKILL.md'), '# hoisted\n')

    expect(resolvePackageRoot({ cwd: nestedApp, entryScriptPath: '/nonexistent/bin.js' })).toBe(realpathSync(fakePkg))
    expect(() => resolvePackageRoot({ packageRoot: resolve(cwd, 'does-not-exist') })).toThrow(
      'Invalid @openwaggle/ts-match package root',
    )
  })

  it('validates --target all atomically and protects live symlinks to non-skill targets', () => {
    const cwd = createTempDir('ts-match-cli-atomic-')
    const claudeExisting = join(cwd, '.claude', 'skills', 'ts-match')
    mkdirSync(claudeExisting, { recursive: true })
    writeFileSync(join(claudeExisting, 'package.json'), '{"name":"keep-me"}\n')

    const failedAll = captureCli(['skill', 'install', '--target', 'all'], cwd)
    expect(failedAll.exitCode).toBe(1)
    expect(failedAll.stderr).toContain('Refusing to overwrite existing non-skill directory')
    expect(existsSync(join(cwd, '.agents', 'skills', 'ts-match'))).toBe(false)

    const externalPkg = join(cwd, 'external-pkg')
    mkdirSync(externalPkg, { recursive: true })
    writeFileSync(join(externalPkg, 'package.json'), '{"name":"external"}\n')
    mkdirSync(join(cwd, 'links'), { recursive: true })
    symlinkSync(externalPkg, join(cwd, 'links', 'ts-match'), 'dir')

    const refusedLiveLink = captureCli(['skill', 'install', '--target', 'links'], cwd)
    expect(refusedLiveLink.exitCode).toBe(1)
    expect(refusedLiveLink.stderr).toContain('Refusing to overwrite existing symlink to non-skill target')

    const forcedLiveLink = captureCli(['skill', 'install', '--target', 'links', '--force'], cwd)
    expect(forcedLiveLink.exitCode).toBe(0)
    expect(existsSync(join(externalPkg, 'package.json'))).toBe(true)

    expect(captureCli(['skill', 'path', 'help'], cwd).exitCode).toBe(1)
    expect(captureCli(['skill', 'install', '--bogus', '--help'], cwd).exitCode).toBe(1)

    const blockedCwd = createTempDir('ts-match-cli-blocked-ancestor-')
    writeFileSync(join(blockedCwd, '.claude'), 'regular file blocking .claude/skills/ts-match')
    const blockedAll = captureCli(['skill', 'install', '--target', 'all'], blockedCwd)
    expect(blockedAll.exitCode).toBe(1)
    expect(blockedAll.stderr).toContain('parent path is not a directory')
    expect(existsSync(join(blockedCwd, '.agents', 'skills', 'ts-match'))).toBe(false)

    const defaultInstallWithClaudeFile = captureCli(['skill', 'install'], blockedCwd)
    expect(defaultInstallWithClaudeFile.exitCode).toBe(0)
    expect(defaultInstallWithClaudeFile.stdout).not.toContain('Tip: detected .claude/')
  })
})
