import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { hashSkillFiles } from './lock.js'
import type { SkillFiles, SkillUpstream } from './lock.js'

const GIT_MAX_BUFFER = 256 * 1024 * 1024

function git(gitDirectory: string, args: readonly string[], input?: string) {
  const result = spawnSync('git', ['--git-dir', gitDirectory, ...args], { input, maxBuffer: GIT_MAX_BUFFER })
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString().trim()}`)
  }
  return result.stdout
}

/** One bare cache repository per upstream under `cacheDirectory`, fetched one commit deep. */
export function upstreamCache(cacheDirectory: string, repository: string) {
  const directory = path.join(cacheDirectory, repository.replace(/^https:\/\//u, '').replace(/[^\w.-]+/gu, '_'))
  mkdirSync(directory, { recursive: true })
  spawnSync('git', ['init', '--bare', '--quiet', directory])
  return directory
}

/** Fetches `ref` (a commit SHA or `HEAD`) and returns the commit SHA and its date. */
export function fetchCommit(cache: string, repository: string, ref: string) {
  git(cache, ['fetch', '--quiet', '--depth=1', '--no-tags', repository, ref])
  const [sha = '', date = ''] = git(cache, ['log', '-1', '--format=%H %cs', 'FETCH_HEAD']).toString().trim().split(' ')
  return { sha, date }
}

function listUpstreamEntries(cache: string, commit: string, upstream: SkillUpstream) {
  const pathspec = upstream.path === '' ? [] : ['--', upstream.path]
  return git(cache, ['ls-tree', '-r', '-z', commit, ...pathspec])
    .toString()
    .split('\0')
    .flatMap((line) => {
      const [meta = '', file = ''] = line.split('\t')
      if (meta.split(' ')[1] !== 'blob') return []
      const relative = upstream.path === '' ? file : file.slice(upstream.path.length + 1)
      return upstream.files === undefined || upstream.files.includes(relative) ? [{ file, relative }] : []
    })
}

/** Upstream files at `commit`, relative to the upstream path, limited to its `files` list. */
export function upstreamFiles(cache: string, commit: string, upstream: SkillUpstream) {
  const entries = listUpstreamEntries(cache, commit, upstream)
  const files = new Map<string, string>()
  if (entries.length === 0) return files
  const output = git(cache, ['cat-file', '--batch'], entries.map((entry) => `${commit}:${entry.file}\n`).join(''))
  let offset = 0
  for (const entry of entries) {
    const headerEnd = output.indexOf('\n', offset)
    const [, type, sizeText] = output.subarray(offset, headerEnd).toString().split(' ')
    if (type !== 'blob') throw new Error(`${entry.file} is missing at ${commit}`)
    const size = Number(sizeText)
    const start = headerEnd + 1
    files.set(entry.relative, output.subarray(start, start + size).toString('utf8'))
    offset = start + size + 1
  }
  return files
}

function fileHash(contents: string) {
  return hashSkillFiles(new Map([['file', contents]]))
}

/** File names added (`+`), removed (`-`) or changed between two copies of a skill. */
export function changedFiles(before: SkillFiles, after: SkillFiles) {
  const names = [...new Set([...before.keys(), ...after.keys()])].sort()
  return names.flatMap((name) => {
    const old = before.get(name)
    const current = after.get(name)
    if (old === undefined) return [`+${name}`]
    if (current === undefined) return [`-${name}`]
    return fileHash(old) === fileHash(current) ? [] : [name]
  })
}

export function describeUpstream(upstream: SkillUpstream) {
  const repository = upstream.repository.replace(/^https:\/\//u, '')
  return upstream.path === '' ? repository : `${repository} ${upstream.path}`
}
