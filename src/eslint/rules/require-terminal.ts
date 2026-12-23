import {
  classifyMatcherRootCall,
  collectMatcherChain,
  createImportedMatchers,
  getAstChild,
  getAstNodeArray,
  getStringProp,
  hasTerminalMethod,
  isAstNode,
  isTerminalMethodName,
  recordTsMatchImport,
  SKILL_POINTER,
} from '../ast.js'
import type { TsMatchAstNode, TsMatchRuleModule } from '../types.js'

const BLOCK_NODE_TYPES = new Set(['BlockStatement', 'Program', 'SwitchCase'])
const CONTINUATION_METHODS = new Set(['with', 'when', 'returnType', 'partial'])

function isDirectMatcherMethodCall(node: TsMatchAstNode, targetName: string) {
  if (node.type !== 'CallExpression') return false
  const callee = getAstChild(node, 'callee')
  if (callee?.type !== 'MemberExpression') return false
  const object = getAstChild(callee, 'object')
  const property = getAstChild(callee, 'property')
  const methodName = property?.type === 'Identifier' ? getStringProp(property, 'name') : undefined
  if (object?.type !== 'Identifier' || getStringProp(object, 'name') !== targetName || methodName === undefined) {
    return false
  }
  return isTerminalMethodName(methodName) || CONTINUATION_METHODS.has(methodName)
}

function isUsedAsMatcherCallOnIdentifier(node: TsMatchAstNode, targetName: string): boolean {
  if (isDirectMatcherMethodCall(node, targetName)) return true

  for (const key of Object.keys(node)) {
    if (key === 'parent') continue
    const child = node[key]
    if (isAstNode(child) && isUsedAsMatcherCallOnIdentifier(child, targetName)) return true
    if (
      Array.isArray(child) &&
      child.some((item) => isAstNode(item) && isUsedAsMatcherCallOnIdentifier(item, targetName))
    ) {
      return true
    }
  }
  return false
}

function isBoundVariableLaterContinued(outerNode: TsMatchAstNode) {
  const declarator = outerNode.parent
  if (!declarator || !isAstNode(declarator) || declarator.type !== 'VariableDeclarator') return false
  if (getAstChild(declarator, 'init') !== outerNode) return false

  const id = getAstChild(declarator, 'id')
  if (!id || id.type !== 'Identifier') return false
  const varName = getStringProp(id, 'name')
  if (!varName) return false

  let scope: TsMatchAstNode | null | undefined = declarator.parent
  while (scope && isAstNode(scope) && !BLOCK_NODE_TYPES.has(scope.type)) {
    scope = scope.parent
  }
  if (!scope || !isAstNode(scope)) return false

  for (const statement of getAstNodeArray(scope, 'body')) {
    if (isUsedAsMatcherCallOnIdentifier(statement, varName)) return true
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
      missingTerminal: `Unfinalized {{kind}} chain. End it with .exhaustive(), .otherwise(...), .cases(...), .safeExhaustive(), or .safeOtherwise(...). See ${SKILL_POINTER}.`,
    },
  },
  create(context) {
    const matchers = createImportedMatchers()
    return {
      ImportDeclaration(node) {
        recordTsMatchImport(node, matchers)
      },
      CallExpression(node) {
        const kind = classifyMatcherRootCall(node, matchers)
        if (!kind) return

        const chain = collectMatcherChain(node, kind)
        if (hasTerminalMethod(chain.steps)) return
        if (isBoundVariableLaterContinued(chain.outerNode)) return

        context.report({
          node: chain.outerNode,
          messageId: 'missingTerminal',
          data: { kind },
        })
      },
    }
  },
}
