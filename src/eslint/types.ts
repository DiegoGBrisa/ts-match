/**
 * Minimal self-contained structural types compatible with ESLint v9+ flat config
 * and ESTree/TSESTree nodes, avoiding any published `.d.ts` dependency on `eslint`.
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
  report(descriptor: TsMatchReportDescriptor): void
}

export interface TsMatchRuleMeta {
  readonly type: 'problem' | 'suggestion' | 'layout'
  readonly docs: {
    readonly description: string
    readonly url?: string
  }
  readonly schema: readonly Readonly<Record<string, unknown>>[]
  readonly messages: Readonly<Record<string, string>>
}

export type TsMatchRuleListener = Readonly<Record<string, (node: TsMatchAstNode) => void>>

export interface TsMatchRuleModule {
  readonly meta: TsMatchRuleMeta
  create(context: TsMatchRuleContext): TsMatchRuleListener
}

export type TsMatchRuleSeverity = 'off' | 'warn' | 'error' | 0 | 1 | 2
export type TsMatchRuleEntry = TsMatchRuleSeverity | [TsMatchRuleSeverity, ...unknown[]]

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
  readonly rules: Readonly<Record<string, TsMatchRuleModule>>
  readonly configs: TsMatchPluginConfigs
}
