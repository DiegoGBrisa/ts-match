import { Linter } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'
import tsMatchPlugin, { meta } from '../index.js'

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

describe('@openwaggle/ts-match/eslint control-flow and binding edge cases', () => {
  it('exports top-level meta for CJS and namespace plugin consumption', () => {
    expect(meta).toEqual({ name: '@openwaggle/ts-match/eslint' })
    expect(tsMatchPlugin.meta).toBe(meta)
  })

  it('accepts let builders assigned inside if/else, try, switch, StaticBlock, and multi-declarator statements', () => {
    const code = `
      import { match } from '@openwaggle/ts-match'

      function byIfElse(ev: Event, flag: boolean) {
        let b
        if (flag) {
          b = match(ev).with('a', () => 1)
        } else {
          b = match(ev).with('b', () => 2)
        }
        return b.otherwise(() => 0)
      }

      function byTry(ev: Event) {
        let b
        try {
          b = match(ev).with('a', () => 1)
        } catch {
          return 0
        }
        return b.otherwise(() => 0)
      }

      function bySwitch(ev: Event, mode: string) {
        let b
        switch (mode) {
          case 'a':
            b = match(ev).with('a', () => 1)
            break
          default:
            b = match(ev).with('b', () => 2)
        }
        return b.otherwise(() => 0)
      }

      class Holder {
        static {
          const b = match(x).with('a', () => 1)
          b.otherwise(() => 0)
        }
      }

      const first = match(x).with('a', () => 1),
        result = first.otherwise(() => 0)
    `
    expect(lintRule(code, 'require-terminal')).toEqual([])
  })

  it('prevents local require leaks, nested binding clobbering, and supports hoisted/member require', () => {
    const localRequireNoLeak = `
      function localHelper() {
        const { match } = require('@openwaggle/ts-match')
        return match(1).with(1, () => 1).exhaustive()
      }
      match('unrelated-global')
    `
    expect(lintRule(localRequireNoLeak, 'require-terminal')).toEqual([])

    const noClobberAndHoisted = `
      import { match } from '@openwaggle/ts-match'

      function a() {
        const { match } = require('@openwaggle/ts-match')
        return match(1).with(1, () => 1).exhaustive()
      }

      function hoisted() {
        return memberMatch(1).with(1, () => 1)
      }

      const memberMatch = require('@openwaggle/ts-match').match
      match(2).with(2, () => 2)
    `
    expect(lintRule(noClobberAndHoisted, 'require-terminal')).toHaveLength(2)
  })

  it('catches overwritten builders, loop/block-function shadowing, and wrong-kind terminals', () => {
    const code = `
      import { match } from '@openwaggle/ts-match'

      function overwritten(x: string) {
        let b = match(x).with('a', () => 1)
        b = match(x).with('b', () => 2)
        return b.otherwise(() => 0)
      }

      function loopShadowed(x: string, items: { exhaustive(): number }[]) {
        const b = match(x).with('a', () => 1)
        for (const b of items) {
          b.exhaustive()
        }
      }

      function blockFnShadowed(x: string) {
        const b = match(x).with('a', () => 1)
        {
          function b() {}
          b.exhaustive()
        }
      }

      const wrongTerminalA = match(x).with('a', () => 1).cases({ a: () => 1 })
      const wrongTerminalB = match(x).with('a', () => 1).safeExhaustive()
    `
    expect(lintRule(code, 'require-terminal')).toHaveLength(5)
  })

  it('does not suggest invalid string paths for numeric literal object keys in prefer-match-by', () => {
    const code = `
      import { match } from '@openwaggle/ts-match'

      const result = match(obj)
        .with({ 0: 'a' }, () => 1)
        .with({ 0: 'b' }, () => 2)
        .exhaustive()
    `
    expect(lintRule(code, 'prefer-match-by')).toEqual([])
  })

  it('accepts ternary, logical, >6-step let, and var builders without hanging, and catches switch shadowing & promise loop advice', () => {
    const validCarriersAndLongBuilder = `
      import { match } from '@openwaggle/ts-match'

      const r1 = (cond ? match(x).with('a', () => 1) : match(x).with('b', () => 2)).otherwise(() => 0)
      function f(existing: unknown) {
        const m = cond ? match(x).with('a', () => 1) : match(x).with('b', () => 2)
        const b = existing ?? match(x).with('a', () => 1)
        if (cond) {
          var v = match(x).with('a', () => 1)
        } else {
          var v = match(x).with('b', () => 2)
        }
        let chain = match(x)
        chain = chain.with('1', () => 1)
        chain = chain.with('2', () => 2)
        chain = chain.with('3', () => 3)
        chain = chain.with('4', () => 4)
        chain = chain.with('5', () => 5)
        chain = chain.with('6', () => 6)
        chain = chain.with('7', () => 7)
        chain = chain.with('8', () => 8)
        return m.otherwise(() => 0) + b.otherwise(() => 0) + v.otherwise(() => 0) + chain.otherwise(() => 0)
      }
    `
    expect(lintRule(validCarriersAndLongBuilder, 'require-terminal')).toEqual([])

    const manyUnfinalizedBranches = [
      "import { match } from '@openwaggle/ts-match'",
      'function build(x: string, c: boolean) {',
      '  let b = match(x)',
      ...Array.from({ length: 25 }, (_, i) => `  if (c) b = b.with('${String(i)}', () => ${String(i)})`),
      '  return b',
      '}',
    ].join('\n')
    expect(lintRule(manyUnfinalizedBranches, 'require-terminal')).toHaveLength(1)

    const switchShadowAndCjs = `
      const { match = fallback } = require('@openwaggle/ts-match')
      const b = match(x).with('a', () => 1)
      switch (tag) {
        case 'a':
          const b = other
          b.exhaustive()
          break
      }
      require('@openwaggle/ts-match').match(x).with('a', () => 1)
    `
    expect(lintRule(switchShadowAndCjs, 'require-terminal')).toHaveLength(2)

    const promiseLoop = `
      import { matchBy } from '@openwaggle/ts-match'
      for (const id of ids) {
        matchBy.promise(fetchOrder(id), 'state').cases({ paid: () => 1 })
      }
    `
    const promiseMsgs = lintRule(promiseLoop, 'no-inline-cases-in-loop')
    expect(promiseMsgs).toHaveLength(1)
    expect(promiseMsgs[0]?.message).toContain('Await the input and reuse a hoisted matchBy.handler<T>()(path)')
  })

  it('tracks builder variables through ternaries, logical fallbacks, aliases, and consistent var scoping', () => {
    const valid = `
      import { match } from '@openwaggle/ts-match'

      function choose(x: string, cond: boolean) {
        const a = match(x).with('a', () => 1)
        const b = match(x).with('b', () => 2)
        return (cond ? a : b).otherwise(() => 0)
      }

      function fallback(x: string, existing?: ReturnType<typeof match>) {
        const a = match(x).with('a', () => 1)
        return (existing ?? a).otherwise(() => 0)
      }

      function alias(x: string) {
        const a = match(x).with('a', () => 1)
        const b = a
        return b.otherwise(() => 0)
      }

      function varInSwitch(x: string, tag: string) {
        var b = match(x).with('a', () => 1)
        switch (tag) {
          case '1':
            var b = b.with('b', () => 2)
            return b.exhaustive()
          default:
            return b.otherwise(() => 0)
        }
      }
    `
    expect(lintRule(valid, 'require-terminal')).toEqual([])

    const innerFunctionVarShadow = `
      import { match } from '@openwaggle/ts-match'

      function outer(x: string) {
        const b = match(x).with('a', () => 1)
        function inner() {
          var b = other
          return b.exhaustive()
        }
        return inner
      }
    `
    expect(lintRule(innerFunctionVarShadow, 'require-terminal')).toHaveLength(1)
  })
})
