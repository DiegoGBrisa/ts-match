import type { TsMatchAstNode } from './types.js'

export const SKILL_POINTER = 'node_modules/@openwaggle/ts-match/skills/ts-match/SKILL.md'

const TS_MATCH_PACKAGES = new Set([
  '@openwaggle/ts-match',
  '@openwaggle/ts-match/match',
  '@openwaggle/ts-match/match-by',
])

const TERMINAL_METHODS = new Set(['exhaustive', 'otherwise', 'safeExhaustive', 'safeOtherwise', 'cases'])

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

const LOOP_NODE_TYPES = new Set([
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
])

const FUNCTION_NODE_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])

const WRAPPER_NODE_TYPES = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSInstantiationExpression',
  'ChainExpression',
])

export type MatcherKind =
  | 'match'
  | 'match.promise'
  | 'match.handler'
  | 'matchBy'
  | 'matchBy.promise'
  | 'matchBy.handler'

export interface ImportedMatchers {
  readonly matchNames: Set<string>
  readonly matchByNames: Set<string>
}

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
  readonly propertyPath: string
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

export function isIdentifier(node: TsMatchAstNode | undefined, name?: string): boolean {
  if (!node || node.type !== 'Identifier') return false
  if (name === undefined) return true
  return getStringProp(node, 'name') === name
}

export function getStaticPropertyName(node: TsMatchAstNode | undefined, computed: boolean): string | undefined {
  if (!node) return undefined
  if (!computed && node.type === 'Identifier') return getStringProp(node, 'name')
  if (node.type === 'Literal') {
    const value = node.value
    if (typeof value === 'string' || typeof value === 'number') return String(value)
  }
  return undefined
}

export function createImportedMatchers(): ImportedMatchers {
  return { matchNames: new Set(), matchByNames: new Set() }
}

export function recordTsMatchImport(node: TsMatchAstNode, matchers: ImportedMatchers) {
  const source = getAstChild(node, 'source')
  const sourceValue = source?.type === 'Literal' && typeof source.value === 'string' ? source.value : undefined
  if (!sourceValue || !TS_MATCH_PACKAGES.has(sourceValue)) return

  for (const specifier of getAstNodeArray(node, 'specifiers')) {
    if (specifier.type !== 'ImportSpecifier') continue
    const imported = getAstChild(specifier, 'imported')
    const local = getAstChild(specifier, 'local')
    const importedName = getStaticPropertyName(imported, false)
    const localName = local ? getStringProp(local, 'name') : undefined
    if (!importedName || !localName) continue

    if (importedName === 'match') matchers.matchNames.add(localName)
    if (importedName === 'matchBy') matchers.matchByNames.add(localName)
  }
}

function unwrapCallee(node: TsMatchAstNode | undefined): TsMatchAstNode | undefined {
  let current = node
  while (current && WRAPPER_NODE_TYPES.has(current.type)) {
    current = getAstChild(current, 'expression')
  }
  return current
}

function getMemberCallName(member: TsMatchAstNode): string | undefined {
  const property = getAstChild(member, 'property')
  const computed = member.computed === true
  return getStaticPropertyName(property, computed)
}

function matchMemberRootCall(callee: TsMatchAstNode, matchers: ImportedMatchers) {
  const object = unwrapCallee(getAstChild(callee, 'object'))
  const propertyName = getMemberCallName(callee)
  if (!object || object.type !== 'Identifier' || !propertyName) return undefined

  const objectName = getStringProp(object, 'name')
  if (!objectName) return undefined
  if (matchers.matchNames.has(objectName)) {
    if (propertyName === 'promise') return 'match.promise'
    if (propertyName === 'handler') return 'match.handler'
  }
  if (matchers.matchByNames.has(objectName) && propertyName === 'promise') return 'matchBy.promise'
  return undefined
}

function matchSimpleRootCall(callee: TsMatchAstNode, matchers: ImportedMatchers) {
  if (callee.type === 'Identifier') {
    const name = getStringProp(callee, 'name')
    if (name && matchers.matchNames.has(name)) return 'match'
    if (name && matchers.matchByNames.has(name)) return 'matchBy'
    return undefined
  }
  return callee.type === 'MemberExpression' ? matchMemberRootCall(callee, matchers) : undefined
}

function isMatchByHandlerFactoryCall(node: TsMatchAstNode, matchers: ImportedMatchers) {
  if (node.type !== 'CallExpression') return false
  const callee = unwrapCallee(getAstChild(node, 'callee'))
  if (!callee || callee.type !== 'MemberExpression') return false
  const object = unwrapCallee(getAstChild(callee, 'object'))
  const propertyName = getMemberCallName(callee)
  if (!object || object.type !== 'Identifier' || propertyName !== 'handler') return false
  const objectName = getStringProp(object, 'name')
  return objectName !== undefined && matchers.matchByNames.has(objectName)
}

export function classifyMatcherRootCall(node: TsMatchAstNode, matchers: ImportedMatchers): MatcherKind | undefined {
  if (node.type !== 'CallExpression') return undefined
  const callee = unwrapCallee(getAstChild(node, 'callee'))
  if (!callee) return undefined

  if (isMatchByHandlerFactoryCall(callee, matchers)) return 'matchBy.handler'
  return matchSimpleRootCall(callee, matchers)
}

export function collectMatcherChain(rootCall: TsMatchAstNode, kind: MatcherKind): MatcherChainInfo {
  const steps: ChainedCallStep[] = []
  let current: TsMatchAstNode = rootCall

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

  return { kind, rootCall, outerNode: current, steps }
}

export function hasTerminalMethod(steps: readonly ChainedCallStep[]): boolean {
  return steps.some((step) => TERMINAL_METHODS.has(step.methodName))
}

export function isTerminalMethodName(methodName: string): boolean {
  return TERMINAL_METHODS.has(methodName)
}

export function isInsideLoopOrIterationCallback(node: TsMatchAstNode): boolean {
  let current = node.parent
  while (current && isAstNode(current)) {
    if (LOOP_NODE_TYPES.has(current.type)) return true

    if (FUNCTION_NODE_TYPES.has(current.type)) {
      const fnParent = current.parent
      if (fnParent && isAstNode(fnParent) && fnParent.type === 'CallExpression') {
        const callee = unwrapCallee(getAstChild(fnParent, 'callee'))
        if (callee?.type === 'MemberExpression') {
          const methodName = getMemberCallName(callee)
          if (methodName && ITERATION_ARRAY_METHODS.has(methodName)) return true
        }
      }
      return false
    }

    current = current.parent
  }
  return false
}

export function extractStaticMemberPath(node: TsMatchAstNode | undefined): StaticMemberPath | undefined {
  const unwrapped = unwrapCallee(node)
  if (!unwrapped || unwrapped.type !== 'MemberExpression') return undefined

  const segments: string[] = []
  let current: TsMatchAstNode | undefined = unwrapped

  while (current?.type === 'MemberExpression') {
    const segment = getMemberCallName(current)
    if (!segment) return undefined
    segments.unshift(segment)
    current = unwrapCallee(getAstChild(current, 'object'))
  }

  if (!current || current.type !== 'Identifier') return undefined
  const rootObjectText = getStringProp(current, 'name')
  if (!rootObjectText || segments.length === 0) return undefined

  const propertyPath = segments.join('.')
  return { rootObjectText, propertyPath, fullText: `${rootObjectText}.${propertyPath}` }
}
