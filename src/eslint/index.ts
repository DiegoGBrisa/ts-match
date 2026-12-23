/**
 * ESLint v9+ flat-config plugin for `@openwaggle/ts-match`.
 *
 * Pure-AST rules with zero runtime dependencies. Add `tsMatch.configs.recommended`
 * for low-noise bug and hot-path checks, or `tsMatch.configs.strict` to also ban
 * `switch` statements in favor of `matchBy(...)` / `match(...)`.
 *
 * @example
 * ```js
 * import tsMatch from '@openwaggle/ts-match/eslint'
 *
 * export default [tsMatch.configs.recommended]
 * ```
 *
 * Full usage guide: `node_modules/@openwaggle/ts-match/skills/ts-match/SKILL.md`
 * (or run `pnpm exec ts-match skill print`).
 *
 * @packageDocumentation
 */
import { noInlineCasesInLoopRule } from './rules/no-inline-cases-in-loop.js'
import { noSwitchRule } from './rules/no-switch.js'
import { preferMatchByRule } from './rules/prefer-match-by.js'
import { requireTerminalRule } from './rules/require-terminal.js'
import type { TsMatchEslintPlugin, TsMatchPluginConfigs, TsMatchRuleModule } from './types.js'

export type {
  TsMatchAstNode,
  TsMatchEslintPlugin,
  TsMatchFlatConfig,
  TsMatchPluginConfigs,
  TsMatchReportDescriptor,
  TsMatchRuleContext,
  TsMatchRuleEntry,
  TsMatchRuleListener,
  TsMatchRuleMeta,
  TsMatchRuleModule,
  TsMatchRuleSeverity,
} from './types.js'

export const rules: Readonly<Record<string, TsMatchRuleModule>> = {
  'require-terminal': requireTerminalRule,
  'no-inline-cases-in-loop': noInlineCasesInLoopRule,
  'prefer-match-by': preferMatchByRule,
  'no-switch': noSwitchRule,
}

const pluginMeta = {
  name: '@openwaggle/ts-match/eslint',
} as const

function createPlugin() {
  const configs: TsMatchPluginConfigs = {
    get recommended() {
      return recommendedConfig
    },
    get strict() {
      return strictConfig
    },
  }

  const plugin: TsMatchEslintPlugin = {
    meta: pluginMeta,
    rules,
    configs,
  }

  const recommendedConfig = {
    name: '@openwaggle/ts-match/recommended',
    plugins: {
      'ts-match': plugin,
    },
    rules: {
      'ts-match/require-terminal': 'error' as const,
      'ts-match/no-inline-cases-in-loop': 'warn' as const,
      'ts-match/prefer-match-by': 'warn' as const,
      'ts-match/no-switch': 'off' as const,
    },
  }

  const strictConfig = {
    name: '@openwaggle/ts-match/strict',
    plugins: {
      'ts-match': plugin,
    },
    rules: {
      'ts-match/require-terminal': 'error' as const,
      'ts-match/no-inline-cases-in-loop': 'error' as const,
      'ts-match/prefer-match-by': 'error' as const,
      'ts-match/no-switch': 'error' as const,
    },
  }

  return plugin
}

/**
 * ESLint v9+ flat-config plugin exposing `rules` and `configs` (`recommended` and `strict`).
 */
export const tsMatchEslintPlugin: TsMatchEslintPlugin = createPlugin()

/**
 * Ready-to-use ESLint v9+ flat-config presets (`recommended` and `strict`).
 */
export const configs: TsMatchPluginConfigs = tsMatchEslintPlugin.configs

export default tsMatchEslintPlugin
