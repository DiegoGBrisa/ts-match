import { describe, expect, it } from 'vitest'
import { collectAdrNumberingViolations } from '../adr-numbering.js'
import {
  MEMORY_INDEX_TOKEN_CAP,
  MEMORY_TOPIC_TOKEN_CAP,
  collectAgentMemoryViolations,
  isMemoryFile,
} from '../agent-memory.js'
import { repositoryStandardViolations } from '../run.js'
import { countO200kTokens } from '../tokens.js'
import { formatViolation } from '../violation.js'

/** Text of about `tokens` o200k tokens: one token per repeated word. */
function textOf(tokens: number) {
  return ' word'.repeat(tokens)
}

describe('agent memory caps', () => {
  it('counts o200k tokens', () => {
    expect(countO200kTokens(textOf(10))).toBe(10)
  })

  it('passes MEMORY.md at its cap and fails it above', () => {
    expect(collectAgentMemoryViolations('MEMORY.md', textOf(MEMORY_INDEX_TOKEN_CAP))).toEqual([])
    const [violation] = collectAgentMemoryViolations('MEMORY.md', textOf(MEMORY_INDEX_TOKEN_CAP + 1))
    expect(violation?.detail).toBe(`${MEMORY_INDEX_TOKEN_CAP + 1} > ${MEMORY_INDEX_TOKEN_CAP} o200k tokens`)
  })

  it('caps each topic file and ignores other files', () => {
    expect(collectAgentMemoryViolations('.agents/memory/tooling.md', textOf(MEMORY_TOPIC_TOKEN_CAP))).toEqual([])
    expect(collectAgentMemoryViolations('.agents/memory/tooling.md', textOf(MEMORY_TOPIC_TOKEN_CAP + 1))).toHaveLength(
      1,
    )
    expect(collectAgentMemoryViolations('README.md', textOf(MEMORY_TOPIC_TOKEN_CAP + 1))).toEqual([])
    expect(isMemoryFile('.agents/memory/nested/topic.md')).toBe(false)
  })

  it('passes when MEMORY.md does not exist', async () => {
    expect(await repositoryStandardViolations(['MEMORY.md'])).toEqual([])
  })
})

describe('ADR numbering', () => {
  it('accepts unique contiguous numbers', () => {
    expect(collectAdrNumberingViolations(['0001-a.md', '0002-b-c.md'])).toEqual([])
  })

  it('reports a bad name, a taken number and a gap', () => {
    const messages = collectAdrNumberingViolations(['0001-a.md', '0001-b.md', '0004-c.md', 'Notes.md']).map(
      formatViolation,
    )
    expect(messages).toEqual([
      'docs/adr/Notes.md:1 Name an ADR file NNNN-lowercase-words.md with the next free four-digit number.',
      'docs/adr:1 ADR number 0001 is taken more than once. Give the newer ADR the next free number and update every reference to it. (0001-a.md, 0001-b.md)',
      'docs/adr:1 ADR numbers are contiguous. Use the lowest free number for the next ADR. (0002)',
      'docs/adr:1 ADR numbers are contiguous. Use the lowest free number for the next ADR. (0003)',
    ])
  })

  it('passes on this repository', async () => {
    expect(await repositoryStandardViolations(['docs/adr/0001-folder-as-module-source-architecture.md'])).toEqual([])
  })
})
