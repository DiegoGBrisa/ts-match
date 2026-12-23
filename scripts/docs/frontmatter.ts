/**
 * Reads the YAML frontmatter of a skill's `SKILL.md`. Skills use a small subset of YAML: `key:
 * value` lines, single- or double-quoted values, and folded (`>`) or literal (`|`) blocks for long
 * values. Nested maps (such as `metadata:`) are skipped. This is enough for `name` and
 * `description` without a YAML dependency.
 */
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u
const KEY_LINE = /^([A-Za-z][\w-]*):(?:\s+(.*))?$/u
const INDENTED = /^\s+\S/u

const SINGLE_QUOTED = /^'(.*)'$/su
const DOUBLE_QUOTED = /^"(.*)"$/su
const BLOCK_STYLES = new Set(['>', '>-', '|', '|-'])

function unquote(value: string) {
  const single = SINGLE_QUOTED.exec(value)?.[1]
  if (single !== undefined) return single.replaceAll("''", "'")
  const double = DOUBLE_QUOTED.exec(value)?.[1]
  if (double !== undefined) return double.replaceAll('\\"', '"').replaceAll('\\\\', '\\')
  return value
}

function blockValue(style: string, lines: readonly string[]) {
  const trimmed = lines.map((line) => line.trim())
  return style.startsWith('|') ? trimmed.join('\n') : trimmed.join(' ')
}

function indentedLines(lines: readonly string[], start: number) {
  const indented: string[] = []
  for (const line of lines.slice(start)) {
    if (!INDENTED.test(line)) break
    indented.push(line)
  }
  return indented
}

/** The frontmatter fields of `markdown`, or `undefined` when it has no frontmatter block. */
export function parseFrontmatter(markdown: string) {
  const block = FRONTMATTER.exec(markdown)?.[1]
  if (block === undefined) return undefined
  const fields = new Map<string, string>()
  const lines = block.split(/\r?\n/u)
  let index = 0
  while (index < lines.length) {
    const keyLine = KEY_LINE.exec(lines[index] ?? '')
    index += 1
    if (keyLine === null) continue
    const [, key = '', rawValue = ''] = keyLine
    const value = rawValue.trim()
    const continuation = indentedLines(lines, index)
    index += continuation.length
    if (BLOCK_STYLES.has(value)) {
      fields.set(key, blockValue(value, continuation))
    } else if (value !== '') {
      fields.set(key, unquote([value, ...continuation.map((line) => line.trim())].join(' ')))
    }
  }
  return fields
}
