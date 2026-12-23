import { Linter } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'
import tsMatchPlugin, { configs, rules, tsMatchEslintPlugin } from '../index.js'

function lintCode(code: string, config: Linter.Config | readonly Linter.Config[]) {
  const linter = new Linter({ configType: 'flat' })
  const userConfigs = Array.isArray(config) ? config : [config]
  return linter.verify(
    code,
    [
      {
        files: ['**/*.ts'],
        languageOptions: {
          parser: tseslint.parser,
          ecmaVersion: 'latest',
          sourceType: 'module',
        },
      },
      ...userConfigs,
    ],
    { filename: 'example.ts' },
  )
}

function singleRuleConfig(ruleName: string, entry: Linter.RuleEntry): Linter.Config {
  return {
    plugins: {
      'ts-match': tsMatchPlugin,
    },
    rules: {
      [`ts-match/${ruleName}`]: entry,
    },
  }
}

describe('@openwaggle/ts-match/eslint', () => {
  it('exports plugin metadata, rules, and recommended/strict presets', () => {
    expect(tsMatchPlugin).toBe(tsMatchEslintPlugin)
    expect(tsMatchPlugin.meta.name).toBe('@openwaggle/ts-match/eslint')
    expect(Object.keys(rules).sort()).toEqual([
      'no-inline-cases-in-loop',
      'no-switch',
      'prefer-match-by',
      'require-terminal',
    ])
    expect(configs.recommended.name).toBe('@openwaggle/ts-match/recommended')
    expect(configs.strict.name).toBe('@openwaggle/ts-match/strict')
  })

  describe('require-terminal', () => {
    const config = singleRuleConfig('require-terminal', 'error')

    it('accepts finalized match, matchBy, promise, handler, and multi-statement builders', () => {
      const code = `
        import { match, matchBy } from '@openwaggle/ts-match'

        const a = match(x).with('ok', () => 1).exhaustive()
        const b = match(x).with('ok', () => 1).otherwise(() => 0)
        const c = match.promise(p).with('ok', () => 1).safeExhaustive()
        const d = matchBy(ev, 'type').cases({ ok: () => 1 })
        const e = matchBy(ev, 'type').partial({ ok: () => 1 }).otherwise(() => 0)
        const f = matchBy.handler<Ev>()('type').with('ok', () => 1).exhaustive()
        const g = match.handler<Ev>().with('ok', () => 1).exhaustive()
        const h = 'hello'.match(/h/)

        function multi(val: string) {
          const builder = match(val).with('a', () => 1)
          return builder.otherwise(() => 0)
        }
      `
      expect(lintCode(code, config)).toEqual([])
    })

    it('flags unfinalized match, matchBy, promise, handler, and aliased chains', () => {
      const code = `
        import { match, matchBy as mb } from '@openwaggle/ts-match'

        match(x).with('ok', () => 1)
        const missingPartialFallback = mb(ev, 'type').partial({ ok: () => 1 })
        const missingPromise = match.promise(p).with('ok', () => 1)
        const missingHandler = mb.handler<Ev>()('type').with('ok', () => 1)
        const danglingVar = match(x).with('ok', () => 1)
        console.log(danglingVar)
      `
      const messages = lintCode(code, config)
      expect(messages).toHaveLength(5)
      for (const message of messages) {
        expect(message.ruleId).toBe('ts-match/require-terminal')
        expect(message.message).toContain('skills/ts-match/SKILL.md')
      }
    })
  })

  describe('no-inline-cases-in-loop', () => {
    const config = singleRuleConfig('no-inline-cases-in-loop', 'error')

    it('allows hoisted handlers, chained .with in loops, and top-level .cases', () => {
      const code = `
        import { matchBy } from '@openwaggle/ts-match'

        const top = matchBy(ev, 'type').cases({ ok: () => 1 })
        const compiled = matchBy.handler<Ev>()('type').cases({ ok: () => 1 })
        for (const item of items) {
          compiled(item)
          matchBy(item, 'type').with('ok', () => 1).exhaustive()
          function deferred(inner: Ev) {
            return matchBy(inner, 'type').cases({ ok: () => 1 })
          }
        }
      `
      expect(lintCode(code, config)).toEqual([])
    })

    it('flags inline matchBy(...).cases({...}) and .partial({...}) inside loops and array callbacks', () => {
      const code = `
        import { matchBy } from '@openwaggle/ts-match'

        for (const item of items) {
          matchBy(item, 'type').cases({ ok: () => 1 })
        }
        const mapped = items.map((item) => matchBy(item, 'type').cases({ ok: () => 1 }))
        while (ready) {
          matchBy.promise(nextItem(), 'type').partial({ ok: () => 1 }).otherwise(() => 0)
        }
      `
      const messages = lintCode(code, config)
      expect(messages).toHaveLength(3)
      for (const message of messages) {
        expect(message.ruleId).toBe('ts-match/no-inline-cases-in-loop')
        expect(message.message).toContain('matchBy.handler<T>()(path)')
      }
    })
  })

  describe('prefer-match-by', () => {
    const config = singleRuleConfig('prefer-match-by', 'error')

    it('ignores structural patterns, mixed keys, single branches, .when, and default switches', () => {
      const code = `
        import { match, P } from '@openwaggle/ts-match'

        const single = match(ev).with({ type: 'a' }, () => 1).otherwise(() => 0)
        const structural = match(ev)
          .with({ type: 'a', id: P.string }, () => 1)
          .with({ type: 'b' }, () => 2)
          .exhaustive()
        const mixedKeys = match(ev)
          .with({ type: 'a' }, () => 1)
          .with({ kind: 'b' }, () => 2)
          .exhaustive()
        const withWhen = match(ev)
          .with({ type: 'a' }, () => 1)
          .when(() => true, () => 2)
          .with({ type: 'b' }, () => 3)
          .exhaustive()
        const shorthand = match(ev)
          .with({ type }, () => 1)
          .with({ type: 'b' }, () => 2)
          .otherwise(() => 0)
        switch (ev.type) {
          case 'a': break
        }
      `
      expect(lintCode(code, config)).toEqual([])
    })

    it('flags match chains where all branches match one literal discriminant key', () => {
      const code = `
        import { match } from '@openwaggle/ts-match'

        const a = match(ev)
          .with({ type: 'a' }, () => 1)
          .with({ type: 'b' }, () => 2)
          .exhaustive()
        const b = match.promise(src)
          .with({ kind: 1 }, { kind: 2 }, () => 'num')
          .with({ kind: 3 }, () => 'three')
          .exhaustive()
        const c = match.handler<Ev>()
          .with({ ok: true }, () => 1)
          .with({ ok: false }, () => 0)
          .exhaustive()
      `
      const messages = lintCode(code, config)
      expect(messages).toHaveLength(3)
      expect(messages[0]?.message).toContain("matchBy(value, 'type')")
      expect(messages[1]?.message).toContain("matchBy.promise(source, 'kind')")
      expect(messages[2]?.message).toContain("matchBy.handler<T>()('ok')")
    })

    it('supports opt-in checkSwitch option for member-expression switch discriminants only', () => {
      const switchConfig = singleRuleConfig('prefer-match-by', ['error', { checkSwitch: true }])
      const code = `
        switch (ev.type) {
          case 'a': break
        }
        switch (status) {
          case 200: break
        }
      `
      const messages = lintCode(code, switchConfig)
      expect(messages).toHaveLength(1)
      expect(messages[0]?.message).toContain("matchBy(ev, 'type')")
    })
  })

  describe('no-switch', () => {
    const config = singleRuleConfig('no-switch', 'error')

    it('gives tailored matchBy vs match suggestions for switch statements', () => {
      const code = `
        switch (event.meta.kind) {
          case 'open': break
        }
        switch (statusCode) {
          case 200: break
        }
      `
      const messages = lintCode(code, config)
      expect(messages).toHaveLength(2)
      expect(messages[0]?.message).toContain("matchBy(event, 'meta.kind')")
      expect(messages[1]?.message).toContain('match(...) or matchBy(...)')
    })
  })

  describe('presets', () => {
    it('applies recommended (low-noise) and strict (bans switch) presets and allows overrides', () => {
      const code = `
        import { match, matchBy } from '@openwaggle/ts-match'

        match(x).with('a', () => 1)
        for (const item of items) {
          matchBy(item, 'type').cases({ a: () => 1 })
        }
        switch (ev.type) {
          case 'a': break
        }
      `
      const recommended = lintCode(code, configs.recommended)
      expect(recommended.map((m) => [m.ruleId, m.severity])).toEqual([
        ['ts-match/require-terminal', 2],
        ['ts-match/no-inline-cases-in-loop', 1],
      ])

      const strict = lintCode(code, configs.strict)
      expect(strict.map((m) => [m.ruleId, m.severity])).toEqual([
        ['ts-match/require-terminal', 2],
        ['ts-match/no-inline-cases-in-loop', 2],
        ['ts-match/no-switch', 2],
      ])

      const strictWithoutSwitch = lintCode(code, [configs.strict, { rules: { 'ts-match/no-switch': 'off' } }])
      expect(strictWithoutSwitch.map((m) => m.ruleId)).toEqual([
        'ts-match/require-terminal',
        'ts-match/no-inline-cases-in-loop',
      ])
    })
  })
})
