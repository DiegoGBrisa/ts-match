import type { ESLint } from 'eslint'
import { noInlineMagicNumbersRule } from './rules/no-inline-magic-numbers.ts'
import { noNonConstAssertionsRule } from './rules/no-non-const-assertions.ts'
import { noRuleBypassCommentsRule } from './rules/no-rule-bypass-comments.ts'
import { preferInferredInternalReturnTypesRule } from './rules/prefer-inferred-internal-return-types.ts'

export const localPlugin: ESLint.Plugin = {
  meta: {
    name: 'ts-match-local',
  },
  rules: {
    'no-inline-magic-numbers': noInlineMagicNumbersRule,
    'no-non-const-assertions': noNonConstAssertionsRule,
    'no-rule-bypass-comments': noRuleBypassCommentsRule,
    'prefer-inferred-internal-return-types': preferInferredInternalReturnTypesRule,
  },
}
