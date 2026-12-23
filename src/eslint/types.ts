/**
 * Minimal self-contained structural types compatible with ESLint v9+ and v10
 * flat config (`ESLint.Plugin`, `Rule.RuleModule`, `Linter.Config`) without any
 * published `.d.ts` dependency on `eslint` or `estree`.
 */
export interface TsMatchAstNode {
  readonly type: string
  readonly parent?: TsMatchAstNode | null
  readonly [key: string]: unknown
}

export interface TsMatchReportDescriptor {
  readonly node: TsMatchAstNode
  readonly messageId: string
  readonly data?: Readonly<Record<string, string>>
}

export interface TsMatchRuleContext {
  readonly options: readonly unknown[]
  readonly sourceCode?: unknown
  report(descriptor: TsMatchReportDescriptor): void
}

export interface TsMatchRuleMeta {
  readonly type: 'problem' | 'suggestion' | 'layout'
  readonly docs: {
    readonly description: string
    readonly url?: string
  }
  readonly schema: Record<string, unknown>[]
  readonly messages: Readonly<Record<string, string>>
}

export type TsMatchRuleListener = Record<string, (node: unknown) => void>

export interface TsMatchRuleModule {
  readonly meta: TsMatchRuleMeta
  create(context: TsMatchRuleContext): TsMatchRuleListener
}

export type TsMatchRuleSeverity = 'off' | 'warn' | 'error' | 0 | 1 | 2
export type TsMatchRuleEntry = TsMatchRuleSeverity | [TsMatchRuleSeverity, ...unknown[]]

export type TsMatchPluginRules = {
  readonly 'require-terminal': TsMatchRuleModule
  readonly 'no-inline-cases-in-loop': TsMatchRuleModule
  readonly 'prefer-match-by': TsMatchRuleModule
  readonly 'no-switch': TsMatchRuleModule
}

export interface TsMatchFlatConfig {
  readonly name: string
  readonly plugins: Readonly<Record<string, TsMatchEslintPlugin>>
  readonly rules: Readonly<Record<string, TsMatchRuleEntry>>
}

export type TsMatchPluginConfigs = {
  readonly recommended: TsMatchFlatConfig
  readonly strict: TsMatchFlatConfig
}

export interface TsMatchEslintPlugin {
  readonly meta: {
    readonly name: string
  }
  readonly rules: TsMatchPluginRules
  readonly configs: TsMatchPluginConfigs
}
