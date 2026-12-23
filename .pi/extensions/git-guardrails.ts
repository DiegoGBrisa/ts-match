/**
 * Project Pi extension: checks every `bash` call, and every `write` or `edit` call, against
 * `scripts/agent-guardrails` before it runs. Skipping or turning off the git hooks and force
 * pushes are blocked with no prompt, with or without a UI; the block reason tells the agent what
 * to do instead.
 *
 * Pi loads `.pi/extensions/*.ts` for a trusted project; OpenWaggle Sessions load it with the
 * project's other resources. See `.agents/verification.md` (Git hooks and agent guardrails).
 *
 * The Pi types are declared here structurally (the fields this file reads), so the repository
 * needs no dependency on the Pi SDK.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type TextEdit, bashCommandDecision, fileToolDecision } from '../../scripts/agent-guardrails/index.js'

/** The part of Pi's `tool_call` event the guardrails read. */
export interface ToolCallEvent {
  readonly type: 'tool_call'
  readonly toolCallId: string
  readonly toolName: string
  readonly input: Readonly<Record<string, unknown>>
}

/** Pi's `tool_call` handler result: block the call with a reason, or let it run. */
export interface ToolCallEventResult {
  readonly block?: boolean
  readonly reason?: string
}

/** The part of Pi's extension context the guardrails read. */
export interface ExtensionContext {
  readonly cwd: string
}

/** The part of Pi's extension API this extension uses. */
export interface ExtensionApi {
  on(
    event: 'tool_call',
    handler: (event: ToolCallEvent, ctx: ExtensionContext) => ToolCallEventResult | undefined,
  ): void
}

function readText(cwd: string, file: string) {
  try {
    return readFileSync(resolve(cwd, file), 'utf8')
  } catch {
    return undefined
  }
}

/**
 * The arguments of `bash`, `write` and `edit` the guardrails read, each still unchecked: a model
 * wrote them, so each field is narrowed where it is read.
 */
interface GuardedToolInput {
  readonly command?: unknown
  readonly path?: unknown
  readonly content?: unknown
  readonly edits?: unknown
  readonly oldText?: unknown
  readonly newText?: unknown
}

function textEdits(input: GuardedToolInput) {
  const { edits, oldText, newText } = input
  if (Array.isArray(edits)) {
    const result: TextEdit[] = edits.flatMap((edit: unknown) =>
      typeof edit === 'object' &&
      edit !== null &&
      'oldText' in edit &&
      'newText' in edit &&
      typeof edit.oldText === 'string' &&
      typeof edit.newText === 'string'
        ? [{ oldText: edit.oldText, newText: edit.newText }]
        : [],
    )
    return result
  }
  const result: TextEdit[] = typeof oldText === 'string' && typeof newText === 'string' ? [{ oldText, newText }] : []
  return result
}

function blockResult(decision: { readonly kind: string; readonly reason?: string }) {
  const result: ToolCallEventResult | undefined =
    decision.kind === 'block' ? { block: true, reason: decision.reason ?? 'Blocked.' } : undefined
  return result
}

/** The guardrail verdict for one tool call, as a Pi `tool_call` result. */
export function guardToolCall(event: ToolCallEvent, cwd: string) {
  const input: GuardedToolInput = { ...event.input }
  const { command, path, content } = input
  if (event.toolName === 'bash' && typeof command === 'string') {
    return blockResult(bashCommandDecision(command))
  }
  if ((event.toolName === 'write' || event.toolName === 'edit') && typeof path === 'string') {
    return blockResult(
      fileToolDecision({
        path,
        ...(event.toolName === 'write' && typeof content === 'string' ? { content } : {}),
        edits: event.toolName === 'edit' ? textEdits(input) : [],
        currentText: event.toolName === 'edit' ? readText(cwd, path) : undefined,
      }),
    )
  }
  return undefined
}

export default function gitGuardrails(pi: ExtensionApi) {
  pi.on('tool_call', (event, ctx) => guardToolCall(event, ctx.cwd))
}
