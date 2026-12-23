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
  StaticBlock: 'body',
  SwitchCase: 'consequent',
}

const FUNCTION_BOUNDARY_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])

const SCOPE_BOUNDARY_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'BlockStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'SwitchStatement',
  'CatchClause',
])

function recommendedTerminals(kind: MatcherKind) {
  if (kind === 'match' || kind === 'match.handler') return '.exhaustive() or .otherwise(...)'
  if (kind === 'match.promise') return '.exhaustive(), .otherwise(...), .safeExhaustive(), or .safeOtherwise(...)'
  if (kind === 'matchBy' || kind === 'matchBy.handler') return '.exhaustive(), .otherwise(...), or .cases(...)'
  return '.exhaustive(), .otherwise(...), .cases(...), .safeExhaustive(), or .safeOtherwise(...)'
}

function isValueCarrierParent(parent: TsMatchAstNode, child: TsMatchAstNode) {
  if (isWrapperNode(parent)) return true
  if (parent.type === 'ConditionalExpression') {
    return getAstChild(parent, 'consequent') === child || getAstChild(parent, 'alternate') === child
  }
  if (parent.type === 'LogicalExpression') {
    if (getAstChild(parent, 'right') === child) return true
    const op = getStringProp(parent, 'operator')
    return (op === '||' || op === '??') && getAstChild(parent, 'left') === child
  }
  return false
}

function liftThroughValueCarriers(node: TsMatchAstNode, kind: MatcherKind) {
  let current = node
  let reachedTerminal = false

  while (current.parent && isAstNode(current.parent)) {
    const parent = current.parent
    if (!isValueCarrierParent(parent, current)) break
    current = parent

    const liftedChain = collectMatcherChain(current, kind)
    if (liftedChain.steps.length > 0) {
      if (hasTerminalMethod(liftedChain.steps, kind)) {
        reachedTerminal = true
        break
      }
      current = liftedChain.outerNode
    }
  }

  return { outerNode: current, reachedTerminal }
}

function isBlockScopedDeclarator(declarator: TsMatchAstNode) {
  const decl = declarator.parent
  if (!decl || !isAstNode(decl) || decl.type !== 'VariableDeclaration') return true
  return getStringProp(decl, 'kind') !== 'var'
}

function getBoundVariableInfo(outerNode: TsMatchAstNode) {
  const parent = outerNode.parent
  if (!parent || !isAstNode(parent)) return undefined

  if (parent.type === 'VariableDeclarator' && getAstChild(parent, 'init') === outerNode) {
    const id = getAstChild(parent, 'id')
    const name = id?.type === 'Identifier' ? getStringProp(id, 'name') : undefined
    if (name) return { name, anchor: parent, isBlockScopedDeclaration: isBlockScopedDeclarator(parent) }
  }

  if (parent.type === 'AssignmentExpression' && parent.operator === '=' && getAstChild(parent, 'right') === outerNode) {
    const left = getAstChild(parent, 'left')
    const name = left?.type === 'Identifier' ? getStringProp(left, 'name') : undefined
    if (name) return { name, anchor: parent, isBlockScopedDeclaration: false }
  }

  return undefined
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

function declarationListDeclaresName(statement: TsMatchAstNode, targetName: string) {
  if (statement.type === 'VariableDeclaration') {
    return getAstNodeArray(statement, 'declarations').some((decl) =>
      patternDeclaresName(getAstChild(decl, 'id'), targetName),
    )
  }
  if (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration') {
    return patternDeclaresName(getAstChild(statement, 'id'), targetName)
  }
  return false
}

function blockDeclaresName(block: TsMatchAstNode, targetName: string) {
  const listKey = STATEMENT_LIST_KEYS[block.type]
  if (listKey === undefined) return false
  return getAstNodeArray(block, listKey).some((stmt) => {
    if (stmt.type === 'VariableDeclaration' && getStringProp(stmt, 'kind') === 'var') return false
    return declarationListDeclaresName(stmt, targetName)
  })
}

function switchShadowsName(node: TsMatchAstNode, targetName: string) {
  for (const switchCase of getAstNodeArray(node, 'cases')) {
    if (getAstNodeArray(switchCase, 'consequent').some((stmt) => declarationListDeclaresName(stmt, targetName))) {
      return true
    }
  }
  return false
}

function scopeNodeShadowsName(node: TsMatchAstNode, targetName: string) {
  if (node.type === 'CatchClause') return patternDeclaresName(getAstChild(node, 'param'), targetName)
  if (FUNCTION_BOUNDARY_TYPES.has(node.type)) {
    const id = getAstChild(node, 'id')
    if (id && patternDeclaresName(id, targetName)) return true
    return getAstNodeArray(node, 'params').some((param) => patternDeclaresName(param, targetName))
  }
  if (node.type === 'ForStatement') {
    const init = getAstChild(node, 'init')
    return init ? declarationListDeclaresName(init, targetName) : false
  }
  if (node.type === 'ForInStatement' || node.type === 'ForOfStatement') {
    const left = getAstChild(node, 'left')
    return left ? declarationListDeclaresName(left, targetName) : false
  }
  if (node.type === 'SwitchStatement') return switchShadowsName(node, targetName)
  if (node.type === 'BlockStatement') return blockDeclaresName(node, targetName)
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

function subsequentSiblingDeclarators(anchor: TsMatchAstNode) {
  if (anchor.type !== 'VariableDeclarator') return []
  const parent = anchor.parent
  if (!parent || !isAstNode(parent) || parent.type !== 'VariableDeclaration') return []
  const declarations = getAstNodeArray(parent, 'declarations')
  const index = declarations.indexOf(anchor)
  return index === -1 ? [] : declarations.slice(index + 1)
}

function collectSubsequentStatementNodes(
  anchor: TsMatchAstNode,
  targetName: string,
  isBlockScopedDeclaration: boolean,
) {
  const nodes: TsMatchAstNode[] = [...subsequentSiblingDeclarators(anchor)]
  let current: TsMatchAstNode = anchor

  while (current.parent && isAstNode(current.parent)) {
    const parent = current.parent
    const listKey = STATEMENT_LIST_KEYS[parent.type]
    if (listKey !== undefined) {
      const statements = getAstNodeArray(parent, listKey)
      const index = statements.indexOf(current)
      if (index !== -1) nodes.push(...statements.slice(index + 1))
      if (isBlockScopedDeclaration || parent.type === 'StaticBlock' || blockDeclaresName(parent, targetName)) break
    }
    if (FUNCTION_BOUNDARY_TYPES.has(parent.type)) break
    current = parent
  }

  return nodes
}

function getUnconditionalOverwriteRhs(statement: TsMatchAstNode, targetName: string) {
  if (statement.type !== 'ExpressionStatement') return undefined
  const expr = getAstChild(statement, 'expression')
  if (!expr || expr.type !== 'AssignmentExpression' || expr.operator !== '=') return undefined
  const left = getAstChild(expr, 'left')
  if (!left || left.type !== 'Identifier' || getStringProp(left, 'name') !== targetName) return undefined
  return getAstChild(expr, 'right')
}

function inspectNodeReferences(node: TsMatchAstNode, name: string, kind: MatcherKind) {
  const refs: TsMatchAstNode[] = []
  collectIdentifierReferences(node, name, refs)
  const continuations: TsMatchAstNode[] = []
  for (const ref of refs) {
    const chain = collectMatcherChain(ref, kind)
    if (chain.steps.length === 0) continue
    if (hasTerminalMethod(chain.steps, kind)) return { finalized: true as const, continuations }
    continuations.push(chain.outerNode)
  }
  return { finalized: false as const, continuations }
}

function isVariableEventuallyFinalized(
  outerNode: TsMatchAstNode,
  kind: MatcherKind,
  visited: Set<TsMatchAstNode>,
): boolean {
  const lifted = liftThroughValueCarriers(outerNode, kind)
  if (lifted.reachedTerminal) return true
  if (visited.has(lifted.outerNode)) return false
  visited.add(lifted.outerNode)

  const bound = getBoundVariableInfo(lifted.outerNode)
  if (!bound) return false

  const subsequentNodes = collectSubsequentStatementNodes(bound.anchor, bound.name, bound.isBlockScopedDeclaration)
  for (const node of subsequentNodes) {
    const overwriteRhs = getUnconditionalOverwriteRhs(node, bound.name)
    const targetNode = overwriteRhs ?? node
    const inspection = inspectNodeReferences(targetNode, bound.name, kind)
    if (inspection.finalized) return true
    if (inspection.continuations.some((nextOuter) => isVariableEventuallyFinalized(nextOuter, kind, visited))) {
      return true
    }
    if (overwriteRhs) return false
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
    const callNodes: TsMatchAstNode[] = []

    return {
      ImportDeclaration(node) {
        if (isAstNode(node)) recordTsMatchImport(node, matchers)
      },
      VariableDeclarator(node) {
        if (isAstNode(node)) recordTsMatchRequire(node, matchers)
      },
      CallExpression(node) {
        if (isAstNode(node)) callNodes.push(node)
      },
      'Program:exit'() {
        for (const node of callNodes) {
          const kind = classifyMatcherRootCall(node, matchers, context)
          if (!kind) continue

          const chain = collectMatcherChain(node, kind)
          if (hasTerminalMethod(chain.steps, kind)) continue
          if (isVariableEventuallyFinalized(chain.outerNode, kind, new Set())) continue

          context.report({
            node: chain.outerNode,
            messageId: 'missingTerminal',
            data: { kind, terminals: recommendedTerminals(kind) },
          })
        }
      },
    }
  },
}
