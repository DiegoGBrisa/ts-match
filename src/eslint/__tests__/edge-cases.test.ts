import { Linter } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'
import tsMatchPlugin from '../index.js'

function lintRule(code: string, ruleName: string, entry: Linter.RuleEntry = 'error') {
  const linter = new Linter({ configType: 'flat' })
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
      {
        plugins: { 'ts-match': tsMatchPlugin },
        rules: { [`ts-match/${ruleName}`]: entry },
      },
    ],
    { filename: 'example.ts' },
  )
}

describe('@openwaggle/ts-match/eslint edge cases', () => {
  it('ignores import type and shadowed bindings, while catching namespace, subpath, and require imports', () => {
    const safeShadowed = `
      import type { match } from '@openwaggle/ts-match'
      import { matchBy } from '@openwaggle/ts-match/match-by'

      function f(match: (s: string) => number, matchBy: (a: number) => number) {
        return match('hi') + matchBy(1)
      }
      const ok = matchBy(ev, 'type').cases({ a: () => 1 })
    `
    expect(lintRule(safeShadowed, 'require-terminal')).toEqual([])

    const namespaceAndCjs = `
      import * as tm from '@openwaggle/ts-match'
      import { match as mSub } from '@openwaggle/ts-match/match'
      const cjs = require('@openwaggle/ts-match')
      const { matchBy: cjsBy } = require('@openwaggle/ts-match/match-by')

      tm.match(x).with('a', () => 1)
      tm.matchBy.handler<Ev>()('type').with('a', () => 1)
      mSub(x).with('a', () => 1)
      cjs.match(x).with('a', () => 1)
      cjsBy(ev, 'type').with('a', () => 1)
    `
    const messages = lintRule(namespaceAndCjs, 'require-terminal')
    expect(messages).toHaveLength(5)
    expect(messages[0]?.message).toContain('.exhaustive() or .otherwise(...)')
    expect(messages[1]?.message).toContain('.exhaustive(), .otherwise(...), or .cases(...)')
  })

  it('handles SwitchCase builders, let reassignment, computed/wrapped terminals, and continued-unfinalized chains', () => {
    const validCases = `
      import { match } from '@openwaggle/ts-match'

      function inSwitch(tag: string, val: string) {
        switch (tag) {
          case 'a': {
            const b = match(val).with('x', () => 1)
            return b.exhaustive()
          }
          case 'b':
            const c = match(val).with('x', () => 1)
            return c['otherwise'](() => 0)
        }
      }

      function viaLet(val: string) {
        let b
        b = match(val).with('x', () => 1)
        const next = b.with('y', () => 2)
        return next!.exhaustive()
      }
    `
    expect(lintRule(validCases, 'require-terminal')).toEqual([])

    const invalidCases = `
      import { match } from '@openwaggle/ts-match'

      function unfinalizedContinuation(val: string) {
        const b = match(val).with('x', () => 1)
        b.with('y', () => 2)
      }

      function shadowedLater(val: string) {
        if (cond) {
          const b = match(val).with('x', () => 1)
          return b.exhaustive()
        }
        const b = match(val).with('x', () => 1)
        function inner(b: { exhaustive(): number }) {
          return b.exhaustive()
        }
        return inner
      }
    `
    expect(lintRule(invalidCases, 'require-terminal')).toHaveLength(2)
  })

  it('avoids false positives on once-executed loop headers and catches wrapped / handler cases in loops', () => {
    const validHeaders = `
      import { matchBy } from '@openwaggle/ts-match'

      for (const item of matchBy(src, 'type').cases({ a: () => [1] })) {
        use(item)
      }
      for (let i = matchBy(src, 'type').cases({ a: () => 0 }); i < 10; i++) {
        use(i)
      }
      items.reduce(fn, () => matchBy(src, 'type').cases({ a: () => 1 }))
    `
    expect(lintRule(validHeaders, 'no-inline-cases-in-loop')).toEqual([])

    const invalidLoopCases = `
      import { matchBy } from '@openwaggle/ts-match'

      for (const item of items) {
        matchBy.handler<Ev>()('type').cases({ a: () => 1 })(item)
      }
      items.map(((item: Ev) => matchBy(item, 'type').cases({ a: () => 1 } satisfies Record<string, unknown>)) as Fn)
    `
    expect(lintRule(invalidLoopCases, 'no-inline-cases-in-loop')).toHaveLength(2)
  })

  it('handles .otherwise, special literals, optional chaining, dotted keys, and numeric indices safely', () => {
    const safeNonExhaustive = `
      import { match } from '@openwaggle/ts-match'

      const fallback = match(unknownInput)
        .with({ type: 'a' }, () => 1)
        .with({ type: 'b' }, () => 2)
        .otherwise(() => 0)
    `
    expect(lintRule(safeNonExhaustive, 'prefer-match-by')).toEqual([])

    const dottedAndLiterals = `
      import { match } from '@openwaggle/ts-match'

      const a = match(ev)
        .with({ 'a.b': -1 } as const, () => 1)
        .with({ 'a.b': null }, () => 2)
        .with({ 'a.b': undefined }, () => 3)
        .with({ 'a.b': \`x\` }, () => 4)
        .exhaustive()
    `
    const dottedMessages = lintRule(dottedAndLiterals, 'prefer-match-by')
    expect(dottedMessages).toHaveLength(1)
    expect(dottedMessages[0]?.message).toContain('matchBy(value, ["a.b"])')

    const switchEdgeCases = `
      switch (ev?.type) {
        case 'a': break
      }
      switch (items[0].type) {
        case 'a': break
      }
      switch (ev['meta.kind']) {
        case 'a': break
      }
    `
    const preferSwitch = lintRule(switchEdgeCases, 'prefer-match-by', ['error', { checkSwitch: true }])
    expect(preferSwitch).toHaveLength(1)
    expect(preferSwitch[0]?.message).toContain('matchBy(ev, ["meta.kind"])')

    const noSwitch = lintRule(switchEdgeCases, 'no-switch')
    expect(noSwitch).toHaveLength(3)
    expect(noSwitch[0]?.message).toContain('match(...) or matchBy(...)')
    expect(noSwitch[1]?.message).toContain('match(...) or matchBy(...)')
    expect(noSwitch[2]?.message).toContain('matchBy(ev, ["meta.kind"])')
  })
})
