import type { ESLint, Linter } from 'eslint'
import tsMatchPlugin, { configs, rules, tsMatchEslintPlugin } from '../index.js'

const pluginCheck: ESLint.Plugin = tsMatchPlugin
const namedPluginCheck: ESLint.Plugin = tsMatchEslintPlugin
const recommendedCheck: Linter.Config = configs.recommended
const strictCheck: Linter.Config = configs.strict
const rulesCheck: NonNullable<ESLint.Plugin['rules']> = rules

void pluginCheck
void namedPluginCheck
void recommendedCheck
void strictCheck
void rulesCheck
