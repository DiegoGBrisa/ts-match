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
import {
  blockDeclaresName,
  collectIdentifierReferences,
  FUNCTION_BOUNDARY_TYPES,
  STATEMENT_LIST_KEYS,
} from './require-terminal-scope.js'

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
    if (chain.steps.length > 0 && hasTerminalMethod(chain.steps, kind))
      return { finalized: true as const, continuations }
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
