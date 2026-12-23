import {
  collectMatcherChain,
  isAstNode,
  isInsideLoopOrIterationCallback,
  SKILL_POINTER,
  unwrapTypeExpression,
} from '../ast.js'
import {
  classifyMatcherRootCall,
  createImportedMatchers,
  recordTsMatchImport,
  recordTsMatchRequire,
} from '../imports.js'
import type { TsMatchAstNode, TsMatchRuleModule } from '../types.js'

const INLINE_MAP_METHODS = new Set(['cases', 'partial'])

export const noInlineCasesInLoopRule: TsMatchRuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow inline matchBy(...).cases({...}) / .partial({...}) inside loops and array callbacks.',
      url: 'https://github.com/OpenWaggle/ts-match#matchbyhandler',
    },
    schema: [],
    messages: {
      inlineCasesInLoop: `Avoid inline matchBy(...).{{method}}({...}) inside loops or array callbacks. Hoist a compiled handler with matchBy.handler<T>()(path) instead. See ${SKILL_POINTER}.`,
      inlinePromiseCasesInLoop: `Avoid inline matchBy.promise(...).{{method}}({...}) inside loops or array callbacks. Await the input and reuse a hoisted matchBy.handler<T>()(path), or use chained .with(...) instead. See ${SKILL_POINTER}.`,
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
          if (kind !== 'matchBy' && kind !== 'matchBy.promise' && kind !== 'matchBy.handler') continue
          if (!isInsideLoopOrIterationCallback(node)) continue

          const chain = collectMatcherChain(node, kind)
          for (const step of chain.steps) {
            if (!INLINE_MAP_METHODS.has(step.methodName)) continue
            const firstArg = unwrapTypeExpression(step.argumentsList[0])
            if (firstArg?.type !== 'ObjectExpression') continue

            context.report({
              node: step.callNode,
              messageId: kind === 'matchBy.promise' ? 'inlinePromiseCasesInLoop' : 'inlineCasesInLoop',
              data: { method: step.methodName },
            })
            break
          }
        }
      },
    }
  },
}
