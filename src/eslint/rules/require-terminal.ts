import {
  collectMatcherChain,
  getAstChild,
  getAstNodeArray,
  getStringProp,
  hasTerminalMethod,
  isAstNode,
  isWrapperNode,
  SKILL_POINTER,
  type MatcherKind,
} from '../ast.js'
import {
  classifyMatcherRootCall,
  createImportedMatchers,
  recordTsMatchImport,
  recordTsMatchRequire,
} from '../imports.js'
import type { TsMatchAstNode, TsMatchRuleModule } from '../types.js'

const STATEMENT_LIST_KEYS: Readonly<Record<string, string>> = {
  BlockStatement: 'body',
  Program: 'body',
  SwitchCase: 'consequent',
}

const SCOPE_BOUNDARY_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'BlockStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'CatchClause',
])

const MAX_DERIVED_HOPS = 6

function recommendedTerminals(kind: MatcherKind) {
  if (kind === 'match' || kind === 'match.handler') return '.exhaustive() or .otherwise(...)'
  if (kind === 'match.promise') return '.exhaustive(), .otherwise(...), .safeExhaustive(), or .safeOtherwise(...)'
  if (kind === 'matchBy' || kind === 'matchBy.handler') return '.exhaustive(), .otherwise(...), or .cases(...)'
  return '.exhaustive(), .otherwise(...), .cases(...), .safeExhaustive(), or .safeOtherwise(...)'
}

function unwrapUpwardWrappers(node: TsMatchAstNode) {
  let current = node
  while (current.parent && isAstNode(current.parent) && isWrapperNode(current.parent)) {
    current = current.parent
  }
  return current
}

function getBoundVariableInfo(outerNode: TsMatchAstNode) {
  const expr = unwrapUpwardWrappers(outerNode)
  const parent = expr.parent
  if (!parent || !isAstNode(parent)) return undefined

  if (parent.type === 'VariableDeclarator' && getAstChild(parent, 'init') === expr) {
    const id = getAstChild(parent, 'id')
    if (id?.type === 'Identifier') {
      const name = getStringProp(id, 'name')
      if (name) return { name, anchor: parent }
    }
  }

  if (parent.type === 'AssignmentExpression' && parent.operator === '=' && getAstChild(parent, 'right') === expr) {
    const left = getAstChild(parent, 'left')
    if (left?.type === 'Identifier') {
      const name = getStringProp(left, 'name')
      if (name) return { name, anchor: parent }
    }
  }

  return undefined
}

function findEnclosingStatementSlice(anchor: TsMatchAstNode) {
  let current: TsMatchAstNode = anchor
  while (current.parent && isAstNode(current.parent)) {
    const parent = current.parent
    const listKey = STATEMENT_LIST_KEYS[parent.type]
    if (listKey !== undefined) {
      const statements = getAstNodeArray(parent, listKey)
      const index = statements.indexOf(current)
      if (index !== -1) return statements.slice(index + 1)
    }
    current = parent
  }
  return []
}

function patternDeclaresName(pattern: TsMatchAstNode | undefined, targetName: string): boolean {
  if (!pattern) return false
  if (pattern.type === 'Identifier') return getStringProp(pattern, 'name') === targetName
  if (pattern.type === 'AssignmentPattern') return patternDeclaresName(getAstChild(pattern, 'left'), targetName)
  if (pattern.type === 'RestElement') return patternDeclaresName(getAstChild(pattern, 'argument'), targetName)
  if (pattern.type === 'ArrayPattern') {
    return getAstNodeArray(pattern, 'elements').some((el) => patternDeclaresName(el, targetName))
  }
  if (pattern.type === 'ObjectPattern') {
    return getAstNodeArray(pattern, 'properties').some((prop) =>
      patternDeclaresName(prop.type === 'Property' ? getAstChild(prop, 'value') : prop, targetName),
    )
  }
  return false
}

function scopeNodeShadowsName(node: TsMatchAstNode, targetName: string) {
  if (node.type === 'CatchClause') return patternDeclaresName(getAstChild(node, 'param'), targetName)
  if (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  ) {
    const id = getAstChild(node, 'id')
    if (id && patternDeclaresName(id, targetName)) return true
    return getAstNodeArray(node, 'params').some((param) => patternDeclaresName(param, targetName))
  }
  if (node.type === 'BlockStatement') {
    for (const stmt of getAstNodeArray(node, 'body')) {
      if (stmt.type !== 'VariableDeclaration') continue
      for (const decl of getAstNodeArray(stmt, 'declarations')) {
        if (patternDeclaresName(getAstChild(decl, 'id'), targetName)) return true
      }
    }
  }
  return false
}

function isReferenceIdentifier(node: TsMatchAstNode, targetName: string) {
  if (node.type !== 'Identifier' || getStringProp(node, 'name') !== targetName) return false
  const parent = node.parent
  const isPropertyKey =
    parent &&
    isAstNode(parent) &&
    parent.type === 'MemberExpression' &&
    getAstChild(parent, 'property') === node &&
    parent.computed !== true
  return !isPropertyKey
}

function collectIdentifierReferences(node: TsMatchAstNode, targetName: string, out: TsMatchAstNode[]) {
  if (SCOPE_BOUNDARY_TYPES.has(node.type) && scopeNodeShadowsName(node, targetName)) return
  if (isReferenceIdentifier(node, targetName)) out.push(node)

  for (const key of Object.keys(node)) {
    if (key === 'parent') continue
    const child = node[key]
    if (isAstNode(child)) collectIdentifierReferences(child, targetName, out)
    else if (Array.isArray(child)) {
      for (const item of child) {
        if (isAstNode(item)) collectIdentifierReferences(item, targetName, out)
      }
    }
  }
}

function isVariableEventuallyFinalized(outerNode: TsMatchAstNode, kind: MatcherKind, remainingHops: number): boolean {
  if (remainingHops <= 0) return false
  const bound = getBoundVariableInfo(outerNode)
  if (!bound) return false

  const laterStatements = findEnclosingStatementSlice(bound.anchor)
  for (const statement of laterStatements) {
    const refs: TsMatchAstNode[] = []
    collectIdentifierReferences(statement, bound.name, refs)
    for (const ref of refs) {
      const chain = collectMatcherChain(ref, kind)
      if (chain.steps.length === 0) continue
      if (hasTerminalMethod(chain.steps)) return true
      if (isVariableEventuallyFinalized(chain.outerNode, kind, remainingHops - 1)) return true
    }
  }
  return false
}

export const requireTerminalRule: TsMatchRuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require match and matchBy chains to end with a terminal method.',
      url: 'https://github.com/OpenWaggle/ts-match#match',
    },
    schema: [],
    messages: {
      missingTerminal: `Unfinalized {{kind}} chain. End it with {{terminals}}. See ${SKILL_POINTER}.`,
    },
  },
  create(context) {
    const matchers = createImportedMatchers()
    return {
      ImportDeclaration(node) {
        if (isAstNode(node)) recordTsMatchImport(node, matchers)
      },
      VariableDeclarator(node) {
        if (isAstNode(node)) recordTsMatchRequire(node, matchers)
      },
      CallExpression(node) {
        if (!isAstNode(node)) return
        const kind = classifyMatcherRootCall(node, matchers, context)
        if (!kind) return

        const chain = collectMatcherChain(node, kind)
        if (hasTerminalMethod(chain.steps)) return
        if (isVariableEventuallyFinalized(chain.outerNode, kind, MAX_DERIVED_HOPS)) return

        context.report({
          node: chain.outerNode,
          messageId: 'missingTerminal',
          data: { kind, terminals: recommendedTerminals(kind) },
        })
      },
    }
  },
}
