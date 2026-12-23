import type { TsMatchAstNode } from './types.js'

export const SKILL_POINTER = 'node_modules/@openwaggle/ts-match/skills/ts-match/SKILL.md'

const SYNC_MATCH_TERMINALS = new Set(['exhaustive', 'otherwise'])
const PROMISE_MATCH_TERMINALS = new Set(['exhaustive', 'otherwise', 'safeExhaustive', 'safeOtherwise'])
const SYNC_MATCH_BY_TERMINALS = new Set(['exhaustive', 'otherwise', 'cases'])
const PROMISE_MATCH_BY_TERMINALS = new Set(['exhaustive', 'otherwise', 'cases', 'safeExhaustive', 'safeOtherwise'])

const ITERATION_ARRAY_METHODS = new Set([
  'map',
  'flatMap',
  'filter',
  'reduce',
  'reduceRight',
  'forEach',
  'some',
  'every',
  'find',
  'findIndex',
])

const FUNCTION_NODE_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])

const WRAPPER_NODE_TYPES = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSInstantiationExpression',
  'ChainExpression',
])

const SAFE_DOT_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u

export type MatcherKind =
  | 'match'
  | 'match.promise'
  | 'match.handler'
  | 'matchBy'
  | 'matchBy.promise'
  | 'matchBy.handler'

export interface ChainedCallStep {
  readonly methodName: string
  readonly callNode: TsMatchAstNode
  readonly argumentsList: readonly TsMatchAstNode[]
}

export interface MatcherChainInfo {
  readonly kind: MatcherKind
  readonly rootCall: TsMatchAstNode
  readonly outerNode: TsMatchAstNode
  readonly steps: readonly ChainedCallStep[]
}

export interface StaticMemberPath {
  readonly rootObjectText: string
  readonly pathArgumentText: string
  readonly fullText: string
}

export function isAstNode(value: unknown): value is TsMatchAstNode {
  return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
}

export function getAstNodeArray(node: TsMatchAstNode, key: string): readonly TsMatchAstNode[] {
  const raw = node[key]
  if (!Array.isArray(raw)) return []
  const nodes: TsMatchAstNode[] = []
  for (const item of raw) {
    if (isAstNode(item)) nodes.push(item)
  }
  return nodes
}

export function getAstChild(node: TsMatchAstNode, key: string): TsMatchAstNode | undefined {
  const raw = node[key]
  return isAstNode(raw) ? raw : undefined
}

export function getStringProp(node: TsMatchAstNode, key: string): string | undefined {
  const raw = node[key]
  return typeof raw === 'string' ? raw : undefined
}

export function unwrapTypeExpression(node: TsMatchAstNode | undefined): TsMatchAstNode | undefined {
  let current = node
  while (current && WRAPPER_NODE_TYPES.has(current.type)) {
    current = getAstChild(current, 'expression')
  }
  return current
}

export function isWrapperNode(node: TsMatchAstNode): boolean {
  return WRAPPER_NODE_TYPES.has(node.type)
}

export function getStaticPropertyName(node: TsMatchAstNode | undefined, computed: boolean): string | undefined {
  if (!node) return undefined
  if (!computed && node.type === 'Identifier') return getStringProp(node, 'name')
  if (node.type === 'Literal') {
    const value = node.value
    if (typeof value === 'string' || typeof value === 'number') return String(value)
  }
  if (computed && node.type === 'TemplateLiteral' && getAstNodeArray(node, 'expressions').length === 0) {
    const quasi = getAstNodeArray(node, 'quasis')[0]
    const value = quasi ? quasi.value : undefined
    if (typeof value === 'object' && value !== null && 'cooked' in value && typeof value.cooked === 'string') {
      return value.cooked
    }
  }
  return undefined
}

export function getMemberCallName(member: TsMatchAstNode): string | undefined {
  const property = getAstChild(member, 'property')
  return getStaticPropertyName(property, member.computed === true)
}

export function collectMatcherChain(rootNode: TsMatchAstNode, kind: MatcherKind): MatcherChainInfo {
  const steps: ChainedCallStep[] = []
  let current: TsMatchAstNode = rootNode

  while (current.parent && isAstNode(current.parent)) {
    let parent: TsMatchAstNode = current.parent
    while (WRAPPER_NODE_TYPES.has(parent.type) && parent.parent && isAstNode(parent.parent)) {
      current = parent
      parent = parent.parent
    }

    if (parent.type !== 'MemberExpression' || getAstChild(parent, 'object') !== current) break
    const methodName = getMemberCallName(parent)
    const callCandidate = parent.parent
    if (!methodName || !callCandidate || !isAstNode(callCandidate) || callCandidate.type !== 'CallExpression') break
    if (getAstChild(callCandidate, 'callee') !== parent) break

    steps.push({
      methodName,
      callNode: callCandidate,
      argumentsList: getAstNodeArray(callCandidate, 'arguments'),
    })
    current = callCandidate
  }

  return { kind, rootCall: rootNode, outerNode: current, steps }
}

function terminalsForKind(kind: MatcherKind) {
  if (kind === 'match' || kind === 'match.handler') return SYNC_MATCH_TERMINALS
  if (kind === 'match.promise') return PROMISE_MATCH_TERMINALS
  if (kind === 'matchBy' || kind === 'matchBy.handler') return SYNC_MATCH_BY_TERMINALS
  return PROMISE_MATCH_BY_TERMINALS
}

export function hasTerminalMethod(steps: readonly ChainedCallStep[], kind: MatcherKind): boolean {
  const allowed = terminalsForKind(kind)
  return steps.some((step) => allowed.has(step.methodName))
}

export function isTerminalMethodName(methodName: string, kind: MatcherKind): boolean {
  return terminalsForKind(kind).has(methodName)
}

function isIterationCallbackFunction(fnNode: TsMatchAstNode) {
  let child: TsMatchAstNode = fnNode
  let parent = fnNode.parent
  while (parent && isAstNode(parent) && WRAPPER_NODE_TYPES.has(parent.type)) {
    child = parent
    parent = parent.parent
  }
  if (!parent || !isAstNode(parent) || parent.type !== 'CallExpression') return false
  if (getAstNodeArray(parent, 'arguments')[0] !== child) return false

  const callee = unwrapTypeExpression(getAstChild(parent, 'callee'))
  if (callee?.type !== 'MemberExpression') return false
  const methodName = getMemberCallName(callee)
  return methodName !== undefined && ITERATION_ARRAY_METHODS.has(methodName)
}

export function isInsideLoopOrIterationCallback(node: TsMatchAstNode): boolean {
  let previous: TsMatchAstNode = node
  let current = node.parent

  while (current && isAstNode(current)) {
    if (current.type === 'WhileStatement' || current.type === 'DoWhileStatement') return true
    if (current.type === 'ForOfStatement' || current.type === 'ForInStatement') {
      if (getAstChild(current, 'body') === previous) return true
    }
    if (current.type === 'ForStatement') {
      if (getAstChild(current, 'init') !== previous) return true
    }
    if (FUNCTION_NODE_TYPES.has(current.type)) {
      return isIterationCallbackFunction(current)
    }
    previous = current
    current = current.parent
  }
  return false
}

export function formatMatchByPathArgument(segments: readonly string[]): string {
  if (segments.every((segment) => SAFE_DOT_IDENTIFIER.test(segment))) {
    return `'${segments.join('.')}'`
  }
  return `[${segments.map((segment) => JSON.stringify(segment)).join(', ')}]`
}

function readNonNumericMemberSegment(member: TsMatchAstNode) {
  if (member.optional === true) return undefined
  const property = getAstChild(member, 'property')
  if (!property) return undefined
  if (member.computed !== true && property.type === 'Identifier') return getStringProp(property, 'name')
  if (property.type === 'Literal' && typeof property.value === 'string') return property.value
  if (member.computed === true && property.type === 'TemplateLiteral') {
    return getStaticPropertyName(property, true)
  }
  return undefined
}

export function extractStaticMemberPath(node: TsMatchAstNode | undefined): StaticMemberPath | undefined {
  const unwrapped = unwrapTypeExpression(node)
  if (!unwrapped || unwrapped.type !== 'MemberExpression') return undefined

  const segments: string[] = []
  let current: TsMatchAstNode | undefined = unwrapped

  while (current?.type === 'MemberExpression') {
    const segment = readNonNumericMemberSegment(current)
    if (segment === undefined) return undefined
    segments.unshift(segment)
    current = unwrapTypeExpression(getAstChild(current, 'object'))
  }

  if (!current || current.type !== 'Identifier') return undefined
  const rootObjectText = getStringProp(current, 'name')
  if (!rootObjectText || segments.length === 0) return undefined

  const pathArgumentText = formatMatchByPathArgument(segments)
  const fullText = segments.every((segment) => SAFE_DOT_IDENTIFIER.test(segment))
    ? `${rootObjectText}.${segments.join('.')}`
    : `${rootObjectText}[${segments.map((segment) => JSON.stringify(segment)).join('][')}]`

  return { rootObjectText, pathArgumentText, fullText }
}
