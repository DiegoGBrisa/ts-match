/**
 * Vendored skills lock (`skills-lock.json`).
 *
 *   bun scripts/skills-lock.ts [check]
 *   bun scripts/skills-lock.ts record <skill...|--all> [--reason <text>] [--fetch]
 *   bun scripts/skills-lock.ts drift [skill...]      (also `bun run skills-lock:drift`)
 *
 * `check` verifies the lock offline. `record` stores the current local hash of each named skill
 * and, with `--reason`, why it differs from upstream; `--fetch` also recomputes each upstream hash
 * at its pinned ref (network). To add a vendored skill, write its entry by hand with `hash` and
 * each upstream `hash` set to "sha256-", then run `record <skill> --fetch`.
 * `drift` fetches each upstream's default branch and reports the vendored skills whose upstream
 * files changed, moved or disappeared since the pinned ref. It needs the network and never runs
 * in `check`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { match } from 'ts-match-stable'
import {
  claimSkillFiles,
  collectSkillsLockViolations,
  decodeSkillsLock,
  hashSkillFiles,
  isPristineSkill,
  readSkillDirectories,
  SKILLS_DIRECTORY,
  SKILLS_LOCK_FILE,
} from './skills-lock/lock.js'
import type { SkillsLock, VendoredSkill } from './skills-lock/lock.js'
import { changedFiles, describeUpstream, fetchCommit, upstreamCache, upstreamFiles } from './skills-lock/upstream.js'
import { CLI_ARGUMENT_OFFSET, JSON_INDENT_SPACES } from './script-utils.js'

const REPOSITORY_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const CACHE_DIRECTORY = path.join(REPOSITORY_ROOT, 'node_modules', '.cache', 'ts-match', 'skills-upstream')
const SHORT_SHA_LENGTH = 12

function readLock() {
  const decoded = decodeSkillsLock(readFileSync(path.join(REPOSITORY_ROOT, SKILLS_LOCK_FILE), 'utf8'))
  if (!decoded.ok) throw new Error(`${SKILLS_LOCK_FILE} is malformed:\n${decoded.issues.join('\n')}`)
  return decoded.lock
}

function writeLock(lock: SkillsLock) {
  const sorted = Object.fromEntries(Object.entries(lock.skills).sort(([left], [right]) => left.localeCompare(right)))
  const text = JSON.stringify({ ...lock, skills: sorted }, null, JSON_INDENT_SPACES)
  writeFileSync(path.join(REPOSITORY_ROOT, SKILLS_LOCK_FILE), `${text}\n`)
}

function drift(names: readonly string[]) {
  const selected = Object.entries(readLock().skills).filter(([name]) => names.length === 0 || names.includes(name))
  const lines: string[] = []
  const counts = { unchanged: 0, changed: 0, missing: 0 }
  for (const [name, skill] of selected) {
    for (const upstream of skill.upstream) {
      const cache = upstreamCache(CACHE_DIRECTORY, upstream.repository)
      fetchCommit(cache, upstream.repository, upstream.ref)
      const pinned = upstreamFiles(cache, upstream.ref, upstream)
      const head = fetchCommit(cache, upstream.repository, 'HEAD')
      const current = upstreamFiles(cache, head.sha, upstream)
      const at = `HEAD ${head.sha.slice(0, SHORT_SHA_LENGTH)} (${head.date})`
      const where = `${name}: ${describeUpstream(upstream)}`
      if (current.size === 0) {
        counts.missing += 1
        lines.push(`${where}: moved or removed at ${at}`)
      } else if (hashSkillFiles(current) === upstream.hash) {
        counts.unchanged += 1
      } else {
        counts.changed += 1
        lines.push(`${where}: changed at ${at}: ${changedFiles(pinned, current).join(', ')}`)
      }
    }
  }
  const total = counts.unchanged + counts.changed + counts.missing
  console.log(
    `skills-lock drift: ${total} upstreams of ${selected.length} vendored skills; ${counts.unchanged} unchanged, ${counts.changed} changed, ${counts.missing} moved or removed`,
  )
  for (const line of lines) console.log(line)
}

function fetchUpstreamHashes(skill: VendoredSkill) {
  const upstream = skill.upstream.map((entry) => {
    const cache = upstreamCache(CACHE_DIRECTORY, entry.repository)
    fetchCommit(cache, entry.repository, entry.ref)
    const files = upstreamFiles(cache, entry.ref, entry)
    if (files.size === 0) throw new Error(`${describeUpstream(entry)} has no files at ${entry.ref}`)
    return { ...entry, hash: hashSkillFiles(files) }
  })
  const [first, ...rest] = upstream
  if (first === undefined) return skill
  const fetched: VendoredSkill = { ...skill, upstream: [first, ...rest] }
  return fetched
}

interface RecordOptions {
  readonly names: readonly string[]
  readonly all: boolean
  readonly reason: string | undefined
  readonly fetch: boolean
}

export function parseRecordArguments(args: readonly string[]) {
  const options: { names: string[]; all: boolean; reason: string | undefined; fetch: boolean } = {
    names: [],
    all: false,
    reason: undefined,
    fetch: false,
  }
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === '--all') options.all = true
    else if (argument === '--fetch') options.fetch = true
    else if (argument === '--reason') {
      index += 1
      options.reason = args[index]
    } else if (argument !== undefined) options.names.push(argument)
  }
  return options
}

function recordOne(name: string, entry: VendoredSkill, files: ReadonlyMap<string, string>, options: RecordOptions) {
  const fetched = options.fetch ? fetchUpstreamHashes(entry) : entry
  const { localEdits: previousReason, ...base } = fetched
  const updated: VendoredSkill = { ...base, hash: hashSkillFiles(files) }
  const reason = options.reason ?? previousReason
  if (isPristineSkill(updated, files)) return updated
  if (reason === undefined || reason.trim() === '') {
    const { unclaimed } = claimSkillFiles(updated, files)
    const additions = unclaimed.length > 0 ? ` (local files: ${unclaimed.join(', ')})` : ''
    throw new Error(`${name} differs from its upstream${additions}; pass --reason <why>.`)
  }
  const edited: VendoredSkill = { ...updated, localEdits: reason }
  return edited
}

function record(options: RecordOptions) {
  const lock = readLock()
  const directories = readSkillDirectories(REPOSITORY_ROOT)
  const names = options.all ? Object.keys(lock.skills) : options.names
  if (names.length === 0) throw new Error('Name the skills to record, or pass --all.')
  const skills = { ...lock.skills }
  for (const name of names) {
    const entry = skills[name]
    const files = directories.get(name)
    if (entry === undefined || files === undefined) {
      throw new Error(`${name} is not a vendored skill with a directory under ${SKILLS_DIRECTORY}.`)
    }
    skills[name] = recordOne(name, entry, files, options)
  }
  writeLock({ ...lock, skills })
  console.log(`skills-lock: recorded ${names.join(', ')}`)
}

function check() {
  const lock = readLock()
  const violations = collectSkillsLockViolations(lock, readSkillDirectories(REPOSITORY_ROOT))
  if (violations.length === 0) {
    console.log(
      `skills-lock: ${Object.keys(lock.skills).length} vendored and ${lock.firstParty.length} first-party skills match the lock`,
    )
    return
  }
  for (const violation of violations) {
    const detail = violation.detail === undefined ? '' : ` (${violation.detail})`
    console.error(`${violation.file}: ${violation.message}${detail}`)
  }
  process.exitCode = 1
}

function main(args: readonly string[]) {
  const [command = 'check', ...rest] = args
  match(command)
    .with('check', () => check())
    .with('record', () => record(parseRecordArguments(rest)))
    .with('drift', () => drift(rest))
    .otherwise(() => {
      throw new Error(`Unknown command "${command}". Use check, record or drift.`)
    })
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(CLI_ARGUMENT_OFFSET))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
