import type { ESLint, Linter, Rule } from 'eslint'
import tsMatchPlugin, { configs, rules, tsMatchEslintPlugin } from '../index.js'

const pluginCheck: ESLint.Plugin = tsMatchPlugin
const namedPluginCheck: ESLint.Plugin = tsMatchEslintPlugin
const recommendedCheck: Linter.Config = configs.recommended
const strictCheck: Linter.Config = configs.strict
const rulesCheck: NonNullable<ESLint.Plugin['rules']> = rules

const requireTerminalRuleCheck: Rule.RuleModule = rules['require-terminal']
const noInlineCasesRuleCheck: Rule.RuleModule = rules['no-inline-cases-in-loop']
const preferMatchByRuleCheck: Rule.RuleModule = rules['prefer-match-by']
const noSwitchRuleCheck: Rule.RuleModule = rules['no-switch']

void pluginCheck
void namedPluginCheck
void recommendedCheck
void strictCheck
void rulesCheck
void requireTerminalRuleCheck
void noInlineCasesRuleCheck
void preferMatchByRuleCheck
void noSwitchRuleCheck
