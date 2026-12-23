import { extractStaticMemberPath, getAstChild, isAstNode, SKILL_POINTER } from '../ast.js'
import type { TsMatchRuleModule } from '../types.js'

export const noSwitchRule: TsMatchRuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow switch statements in favor of exhaustive matchBy(...) or match(...) expressions.',
      url: 'https://github.com/OpenWaggle/ts-match#why-not-just-use-switch',
    },
    schema: [],
    messages: {
      avoidSwitchMember: `Avoid switch on "{{full}}"; use matchBy({{object}}, {{path}}) from '@openwaggle/ts-match' for exhaustive discriminant dispatch. See ${SKILL_POINTER}.`,
      avoidSwitchGeneral: `Avoid switch statements; use match(...) or matchBy(...) from '@openwaggle/ts-match' for exhaustive branching. See ${SKILL_POINTER}.`,
    },
  },
  create(context) {
    return {
      SwitchStatement(node) {
        if (!isAstNode(node)) return
        const memberPath = extractStaticMemberPath(getAstChild(node, 'discriminant'))
        if (memberPath) {
          context.report({
            node,
            messageId: 'avoidSwitchMember',
            data: {
              full: memberPath.fullText,
              object: memberPath.rootObjectText,
              path: memberPath.pathArgumentText,
            },
          })
          return
        }

        context.report({
          node,
          messageId: 'avoidSwitchGeneral',
        })
      },
    }
  },
}
