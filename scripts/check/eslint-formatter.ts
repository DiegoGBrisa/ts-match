/**
 * ESLint formatter for the check runner: one `file:line:col rule message` line per problem, paths
 * relative to the working directory, nothing when clean.
 *
 *   bun --bun eslint --format ./scripts/check/eslint-formatter.ts <files>
 */
import path from 'node:path'

interface LintMessage {
  readonly line?: number
  readonly column?: number
  readonly ruleId?: string | null
  readonly message: string
}

interface LintResult {
  readonly filePath: string
  readonly messages: readonly LintMessage[]
}

export default function formatLintResults(results: readonly LintResult[]) {
  const lines = results.flatMap((result) => {
    const file = path.relative(process.cwd(), result.filePath).split(path.sep).join('/')
    return result.messages.map(
      (message) =>
        `${file}:${message.line ?? 1}:${message.column ?? 1} ${message.ruleId ?? 'eslint'} ${message.message}`,
    )
  })
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`
}
