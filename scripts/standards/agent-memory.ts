/**
 * Project memory caps (ADR 0005). `MEMORY.md` is the index every agent reads first, so it stays
 * small; each topic file under `.agents/memory/` is read only when its trigger matches, and the cap
 * keeps one load cheap. Counted in o200k tokens. A topic that reaches its cap is split, not trimmed.
 */
import { countO200kTokens } from './tokens.js'
import type { Violation } from './violation.js'

export const MEMORY_INDEX_FILE = 'MEMORY.md'
const MEMORY_TOPIC_DIRECTORY = '.agents/memory/'
export const MEMORY_INDEX_TOKEN_CAP = 2_000
export const MEMORY_TOPIC_TOKEN_CAP = 12_000

export function isMemoryTopic(file: string) {
  return (
    file.startsWith(MEMORY_TOPIC_DIRECTORY) &&
    file.endsWith('.md') &&
    !file.slice(MEMORY_TOPIC_DIRECTORY.length).includes('/')
  )
}

/** Whether a file is one the memory rules read. */
export function isMemoryFile(file: string) {
  return file === MEMORY_INDEX_FILE || isMemoryTopic(file)
}

function sizeViolation(file: string, contents: string, cap: number, remedy: string) {
  const tokens = countO200kTokens(contents)
  if (tokens <= cap) return [] satisfies Violation[]
  return [
    { file, detail: `${tokens} > ${cap} o200k tokens`, message: `Project memory file is over its cap. ${remedy}` },
  ] satisfies Violation[]
}

/** The cap for one file: MEMORY.md or a topic under `.agents/memory/`; other files pass. */
export function collectAgentMemoryViolations(file: string, contents: string) {
  if (file === MEMORY_INDEX_FILE) {
    return sizeViolation(
      file,
      contents,
      MEMORY_INDEX_TOKEN_CAP,
      'Keep MEMORY.md to one line per topic; findings belong in .agents/memory/<topic>.md.',
    )
  }
  if (!isMemoryTopic(file)) return [] satisfies Violation[]
  return sizeViolation(
    file,
    contents,
    MEMORY_TOPIC_TOKEN_CAP,
    'Split the topic into narrower topic files and index each one in MEMORY.md.',
  )
}
