/**
 * Repository standards (`bun run check:repository-standards`): the project memory caps, ADR
 * numbering, and the skills lock (`scripts/skills-lock/lock.ts`).
 *
 *   bun scripts/standards/run.ts [files...]
 *
 * With files (the check runner's `--changed`), the memory caps run on those files only, and the
 * ADR rule runs when one of them is under `docs/adr/`, and the skills lock rule when one is the lock
 * or a skill file. Prints one `file:line message` line per
 * violation and nothing when clean.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { listRepositoryFiles } from '../check/repository-files.js'
import { collectRepositorySkillsLockViolations } from '../skills-lock/lock.js'
import { collectAgentMemoryViolations, isMemoryFile } from './agent-memory.js'
import { collectAdrNumberingViolations, isAdrFile } from './adr-numbering.js'
import { formatViolation, type Violation } from './violation.js'

const SCRIPT_ARGUMENTS_START = 2
const SKILLS_LOCK_FILE = 'skills-lock.json'
const SKILLS_LOCK_INPUT = /^(?:skills-lock\.json$|\.agents\/skills\/|skills\/)/u

/** The skills lock rule, once the lock exists. */
function skillsLockViolations(scoped: boolean, files: readonly string[]) {
  if (!existsSync(SKILLS_LOCK_FILE)) return []
  if (scoped && !files.some((file) => SKILLS_LOCK_INPUT.test(file))) return []
  return collectRepositorySkillsLockViolations(process.cwd())
}

async function readExisting(file: string) {
  try {
    return await readFile(file, 'utf8')
  } catch {
    return undefined
  }
}

async function memoryViolations(files: readonly string[]) {
  const memory = files.filter(isMemoryFile)
  const texts = await Promise.all(memory.map(readExisting))
  return memory.flatMap((file, index) => {
    const text = texts[index]
    return text === undefined ? [] : collectAgentMemoryViolations(file, text)
  })
}

/** Every violation over the repository, or over `requested` files when given. */
export async function repositoryStandardViolations(requested: readonly string[]) {
  const repositoryFiles = await listRepositoryFiles()
  const scoped = requested.length > 0
  const files = scoped ? requested.map((file) => file.split(path.sep).join('/')) : repositoryFiles
  const adrs = !scoped || files.some(isAdrFile) ? repositoryFiles.filter(isAdrFile) : []
  const violations: Violation[] = [
    ...(await memoryViolations(files)),
    ...(adrs.length === 0 ? [] : collectAdrNumberingViolations(adrs.map((file) => path.posix.basename(file)))),
    ...skillsLockViolations(scoped, files),
  ]
  return violations
}

if (import.meta.main) {
  const violations = await repositoryStandardViolations(process.argv.slice(SCRIPT_ARGUMENTS_START))
  for (const violation of violations) console.log(formatViolation(violation))
  process.exitCode = violations.length > 0 ? 1 : 0
}
