import { mkdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultConcurrency, parseRunArguments } from '../arguments.js'
import formatLintResults from '../eslint-formatter.js'
import { FALLBACK_TAIL_LINES, MAX_PRINTED_FINDINGS, capFindings, parseFindings } from '../findings.js'
import { MAX_SCOPED_FILES, markMissingScripts, planAll, planChanged, selectSteps } from '../plan.js'
import { CHECK_OUTPUT_DIRECTORY, type StepReport, summaryLine } from '../report.js'
import { executeSteps } from '../scheduler.js'
import { type CheckStep, validateStepGraph } from '../step-model.js'
import { GATES, STEPS } from '../steps.js'

function step(id: string, extra: Partial<CheckStep> = {}) {
  const result: CheckStep = {
    id,
    summary: id,
    commands: [['true']],
    inputs: [],
    findings: 'generic',
    hint: `rerun ${id}`,
    ...extra,
  }
  return result
}

function report(id: string, status: StepReport['status']) {
  const result: StepReport = { id, status, startMs: 0, durationMs: 1000, exitCode: 0, log: `${id}.log`, commands: [] }
  return result
}

const environment = (values: Record<string, string>) => (name: string) => values[name]

describe('the declared step graph', () => {
  it('is valid, and every gate step exists', () => {
    expect(validateStepGraph(STEPS, GATES)).toEqual([])
  })

  it('covers everything the old serial check ran, plus the new gates', () => {
    const check = GATES.find((gate) => gate.id === 'check')?.steps ?? []
    for (const id of [
      'architecture',
      'format',
      'build',
      'lint',
      'typecheck',
      'typecheck-benchmarks',
      'type-tests',
      'diagnostics',
      'editor-dx',
      'coverage',
      'smoke-exports',
      'docs',
      'examples',
      'no-cheating',
      'repository-standards',
      'scripts-tests',
      'bench-types',
      'bench-bundle',
      'bench-runtime',
      'docs-benchmarks',
    ]) {
      expect(check).toContain(id)
    }
  })

  it('runs the affected tests in verify, uncached, and the runtime gate alone', () => {
    const verify = GATES.find((gate) => gate.id === 'verify')
    expect(verify?.steps).toContain('test-affected')
    expect(STEPS.find((entry) => entry.id === 'test-affected')?.cache).toBeUndefined()
    expect(STEPS.find((entry) => entry.id === 'bench-runtime')?.exclusive).toBe(true)
  })

  it('runs the editor-DX tests alone: in check as editor-dx, in verify as editor-dx-affected', () => {
    const steps = (id: string) => GATES.find((gate) => gate.id === id)?.steps ?? []
    expect(steps('verify')).toContain('editor-dx-affected')
    expect(steps('verify')).not.toContain('editor-dx')
    expect(steps('check')).toContain('editor-dx')
    expect(steps('check')).not.toContain('editor-dx-affected')
    for (const id of ['editor-dx', 'editor-dx-affected']) {
      expect(STEPS.find((entry) => entry.id === id)?.exclusive).toBe(true)
    }
  })

  it('rebuilds when a script the build runs changes', () => {
    const inputs = STEPS.find((entry) => entry.id === 'build')?.inputs ?? []
    expect(inputs).toEqual(expect.arrayContaining(['scripts/write-cjs-package-json.ts', 'scripts/script-utils.ts']))
  })
})

describe('validateStepGraph', () => {
  it('reports unknown dependencies, duplicates and cycles', () => {
    const steps = [
      step('a', { dependsOn: ['b'] }),
      step('b', { dependsOn: ['a'] }),
      step('c', { dependsOn: ['missing'] }),
      step('c'),
    ]
    expect(validateStepGraph(steps, [{ id: 'g', summary: '', steps: ['zzz'] }])).toEqual([
      'step "c" is declared twice',
      'step "c" depends on unknown "missing"',
      'gate "g" lists unknown step "zzz"',
      'dependency cycle: a -> b -> a',
    ])
  })
})

describe('parseRunArguments', () => {
  it('reads the gate, id lists and switches', () => {
    expect(
      parseRunArguments(['verify', '--only', 'lint,format', '--skip=docs', '--changed', '--no-cache'], environment({})),
    ).toMatchObject({ gate: 'verify', only: ['lint', 'format'], skip: ['docs'], changed: true, cache: false })
  })

  it('takes the concurrency from the flag, then CHECK_CONCURRENCY, then the cores', () => {
    expect(parseRunArguments(['--concurrency', '3'], environment({ CHECK_CONCURRENCY: '5' })).concurrency).toBe(3)
    expect(parseRunArguments([], environment({ CHECK_CONCURRENCY: '5' })).concurrency).toBe(5)
    expect(defaultConcurrency(14)).toBe(7)
    expect(defaultConcurrency(2)).toBe(2)
  })

  it('rejects unknown options and missing values', () => {
    expect(() => parseRunArguments(['--fast'], environment({}))).toThrow('unknown option --fast')
    expect(() => parseRunArguments(['--only'], environment({}))).toThrow('--only needs a value')
    expect(() => parseRunArguments(['--concurrency', '0'], environment({}))).toThrow('positive integer')
  })
})

describe('planning', () => {
  const steps = [
    step('build'),
    step('lint', {
      dependsOn: ['build'],
      changedFiles: { files: ['**/*.ts'], fullRunOn: ['eslint.config.mjs'], command: (files) => ['eslint', ...files] },
    }),
    step('docs'),
  ]
  const gate = { id: 'check', summary: '', steps: ['lint', 'docs'] }

  it('adds dependencies and drops skipped steps', () => {
    expect(selectSteps(steps, gate, { only: [], skip: ['docs'] }).map((entry) => entry.id)).toEqual(['build', 'lint'])
    expect(() => selectSteps(steps, gate, { only: [], skip: ['doc'] })).toThrow('--skip names unknown step "doc"')
  })

  it('scopes file steps to the changed files, dot files included, with their dependencies', () => {
    const planned = planChanged(steps, steps, ['src/a.ts', '.pi/extensions/b.ts', 'README.md'])
    expect(planned.map((entry) => [entry.step.id, entry.commands])).toEqual([
      ['build', [['true']]],
      ['lint', [['eslint', 'src/a.ts', '.pi/extensions/b.ts']]],
    ])
  })

  it('runs a file step whole on a config change or a long list, and marks it unchanged with no files', () => {
    expect(planChanged(steps, steps, ['eslint.config.mjs'])[1]?.commands).toEqual([['true']])
    const many = Array.from({ length: MAX_SCOPED_FILES + 1 }, (_, index) => `f${index}.ts`)
    expect(planChanged(steps, steps, many)[1]?.commands).toEqual([['true']])
    expect(planChanged(steps, steps, ['README.md'])).toEqual([{ step: steps[1], commands: [], unchanged: true }])
  })

  it('marks a step whose package.json script does not exist', () => {
    const planned = markMissingScripts(planAll([step('bench', { requiresScript: 'bench:check' })]), new Set())
    expect(planned[0]).toMatchObject({ commands: [], missingScript: 'bench:check' })
    expect(markMissingScripts(planned.slice(0, 0), new Set())).toEqual([])
  })
})

describe('findings', () => {
  it('compacts tsc errors and Prettier warnings to file:line:col', () => {
    expect(parseFindings('tsc', "src/a.ts(3,7): error TS2322: Type 'x' is wrong.\n")).toEqual([
      "src/a.ts:3:7 TS2322 Type 'x' is wrong.",
    ])
    expect(
      parseFindings('generic', 'Checking formatting...\n[warn] src/a.ts\n[warn] Code style issues found\n'),
    ).toEqual(['src/a.ts:1:1 not formatted with Prettier'])
  })

  it('keeps Vitest failures and error lines, and falls back to the end of the log', () => {
    const log = ' FAIL  src/a.test.ts > a > works\nAssertionError: expected 1 to be 2\n ❯ src/a.test.ts:4:7\nnoise\n'
    expect(parseFindings('vitest', log)).toEqual([
      'FAIL  src/a.test.ts > a > works',
      'AssertionError: expected 1 to be 2',
      '❯ src/a.test.ts:4:7',
    ])
    const noise = Array.from({ length: FALLBACK_TAIL_LINES + 5 }, (_, index) => `line ${index}`).join('\n')
    expect(parseFindings('generic', noise)).toHaveLength(FALLBACK_TAIL_LINES)
  })

  it('caps the findings and names the log', () => {
    const many = Array.from({ length: MAX_PRINTED_FINDINGS + 2 }, (_, index) => `f:${index}`)
    expect(capFindings(many, 'x.log').at(-1)).toBe('... 2 more in x.log')
  })

  it('formats ESLint results as one located line each', () => {
    const results = [
      { filePath: `${process.cwd()}/src/a.ts`, messages: [{ line: 2, column: 3, ruleId: 'complexity', message: 'm' }] },
    ]
    expect(formatLintResults(results)).toBe('src/a.ts:2:3 complexity m\n')
    expect(formatLintResults([])).toBe('')
  })
})

describe('summaryLine', () => {
  it('is one line when green, naming cached and unchanged steps', () => {
    expect(summaryLine('check', [report('a', 'passed'), report('b', 'cached'), report('c', 'unchanged')], 2500)).toBe(
      'check: 2 steps passed in 2.5s (1 cached; 1 with no changed files)',
    )
  })

  it('names the failed steps and counts the blocked ones', () => {
    expect(summaryLine('verify', [report('a', 'failed'), report('b', 'blocked')], 1000)).toBe(
      'verify: 1 of 2 steps failed (a) in 1.0s; 1 not run',
    )
  })
})

describe('executeSteps', () => {
  it('runs the graph, blocks dependents of a failure, fails missing scripts and runs exclusive steps last', async () => {
    mkdirSync(CHECK_OUTPUT_DIRECTORY, { recursive: true })
    const planned = markMissingScripts(
      planAll([
        step('test-runner-exclusive', { exclusive: true }),
        step('test-runner-ok'),
        step('test-runner-fail', { commands: [['false']] }),
        step('test-runner-blocked', { dependsOn: ['test-runner-fail'] }),
        step('test-runner-missing', { requiresScript: 'no-such-script' }),
      ]),
      new Set(),
    )
    const { reports } = await executeSteps(planned, { cache: false, concurrency: 2 }, performance.now())
    const status = Object.fromEntries([...reports.values()].map((entry) => [entry.id, entry.status]))
    expect(status).toEqual({
      'test-runner-exclusive': 'passed',
      'test-runner-ok': 'passed',
      'test-runner-fail': 'failed',
      'test-runner-blocked': 'blocked',
      'test-runner-missing': 'failed',
    })
    const exclusiveStart = reports.get('test-runner-exclusive')?.startMs ?? 0
    const okEnd = (reports.get('test-runner-ok')?.startMs ?? 0) + (reports.get('test-runner-ok')?.durationMs ?? 0)
    expect(exclusiveStart).toBeGreaterThanOrEqual(okEnd)
  })
})
