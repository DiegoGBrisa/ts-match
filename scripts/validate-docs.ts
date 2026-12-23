import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const DOC_FILES = [
  'README.md',
  'docs/design.md',
  'docs/release.md',
  'skills/ts-match/SKILL.md',
  'skills/ts-match/references/match-by.md',
  'skills/ts-match/references/patterns.md',
  'skills/ts-match/references/promises-and-errors.md',
] as const
const linkPattern = /!?\[[^\]]*\]\(([^)]+)\)/gu
const missingLinks: string[] = []

for (const docFile of DOC_FILES) {
  const content = readFileSync(docFile, 'utf8')
  const baseDir = dirname(resolve(docFile))

  for (const match of content.matchAll(linkPattern)) {
    const rawTarget = match[1]
    if (!rawTarget) continue

    const target = rawTarget.trim().split(/\s+/u)[0]?.split('#')[0]
    if (!target || target.startsWith('#')) continue
    if (/^(?:https?:|mailto:)/u.test(target)) continue

    if (!existsSync(resolve(baseDir, target))) missingLinks.push(`${docFile} -> ${target}`)
  }
}

if (missingLinks.length > 0) {
  throw new Error(`Documentation contains missing local links: ${missingLinks.join(', ')}`)
}

console.log('README and docs links ok')
