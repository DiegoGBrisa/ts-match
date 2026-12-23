import {
  classifyMatcherRootCall,
  collectMatcherChain,
  createImportedMatchers,
  isInsideLoopOrIterationCallback,
  recordTsMatchImport,
  SKILL_POINTER,
} from '../ast.js'
import type { TsMatchRuleModule } from '../types.js'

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
        if (kind !== 'matchBy' && kind !== 'matchBy.promise') return
        if (!isInsideLoopOrIterationCallback(node)) return

        const chain = collectMatcherChain(node, kind)
        for (const step of chain.steps) {
          if (!INLINE_MAP_METHODS.has(step.methodName)) continue
          const firstArg = step.argumentsList[0]
          if (firstArg?.type !== 'ObjectExpression') continue

          context.report({
            node: step.callNode,
            messageId: 'inlineCasesInLoop',
            data: { method: step.methodName },
          })
          return
        }
      },
    }
  },
}
