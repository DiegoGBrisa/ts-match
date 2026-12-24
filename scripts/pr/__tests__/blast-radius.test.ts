import { describe, expect, it } from 'vitest'
import { benchmarkSummary, numericLeaves, renderBenchmarkDeltas, resultDeltas } from '../benchmark-deltas.js'
import { GITHUB_COMMENT_MAX_CHARACTERS, parseNameStatus, renderBlastRadius } from '../blast-radius.js'
import { classifyArea } from '../blast-radius-rules.js'
import { changedPackageFields, classifyPackageJsonChange } from '../package-json-risk.js'

const SHA = 'c'.repeat(40)
const NO_BENCHMARKS = { base: 'main', files: [], runtimeLog: undefined }

function render(changedFiles: ReturnType<typeof parseNameStatus>) {
  return renderBlastRadius({
    benchmarks: NO_BENCHMARKS,
    changedFiles,
    gateCommands: ['bun run check'],
    headSha: SHA,
    packageJson: {},
    range: 'a...b',
  })
}

describe('blast radius', () => {
  it('rates the PR by its riskiest area and lists each area', () => {
    const changedFiles = parseNameStatus(
      'M\tsrc/types/index.ts\nA\tsrc/match/__tests__/x.test.ts\nR100\tdocs/a.md\tdocs/b.md\nM\tsrc/runtime/core.ts',
    )
    const { report, risk, summary } = render(changedFiles)

    expect(risk).toBe('High')
    expect(changedFiles[2]).toEqual({ path: 'docs/b.md', previousPath: 'docs/a.md', status: 'R100' })
    expect(report).toContain('<!-- ts-match:blast-radius-report -->')
    expect(report).toContain('Public entry points (High, 1 file)')
    expect(report).toContain('Runtime hot paths (Medium, 1 file)')
    expect(report).toContain('Tests, type tests and fixtures (Low, 1 file)')
    expect(summary('https://example.test/c')).toMatch(
      /^<!-- ts-match:blast-radius -->\n## Blast radius[\s\S]*Full report: https:\/\/example\.test\/c[\s\S]*<!-- \/ts-match:blast-radius -->$/,
    )
  })

  // A 5,000-file PR rendered a 352 KB report that GitHub refused with HTTP 422.
  it('shortens the file lists until the report fits in one GitHub comment', () => {
    const changedFiles = parseNameStatus(
      Array.from({ length: 6000 }, (_, index) => `M\tsrc/runtime/some/long/path/file-${String(index)}.ts`).join('\n'),
    )
    const { report } = render(changedFiles)

    expect(report.length).toBeLessThanOrEqual(GITHUB_COMMENT_MAX_CHARACTERS)
    expect(report).toContain('Runtime hot paths (Medium, 6000 files)')
    expect(report).toMatch(/- … and \d+ files more: `git diff --name-status a\.\.\.b`/u)
  })

  it('lists every file when the report fits', () => {
    const { report } = render(parseNameStatus('M\tdocs/a.md\nM\tdocs/b.md'))

    expect(report).toContain('- M `docs/b.md`')
    expect(report).not.toContain('more:')
  })

  it.each([
    ['src/types/match-by-arguments.ts', 'type-level', 'High'],
    ['src/match/sync-builder.ts', 'type-level', 'High'],
    ['src/index.ts', 'public-exports', 'High'],
    ['src/patterns/index.ts', 'public-exports', 'High'],
    ['src/cli/bin.ts', 'cli', 'High'],
    ['src/eslint/rules/x.ts', 'eslint-plugin', 'High'],
    ['diagnostics/exhaustive.ts', 'diagnostics', 'High'],
    ['skills/ts-match/SKILL.md', 'shipped-skill', 'High'],
    ['.github/workflows/ci.yml', 'ci-release', 'High'],
    ['bun.lock', 'ci-release', 'High'],
    ['src/runtime/core.ts', 'runtime', 'Medium'],
    ['src/match/runtime.ts', 'runtime', 'Medium'],
    ['benchmarks/runtime-budgets.json', 'budgets', 'Medium'],
    ['benchmarks/runtime-exceptions.json', 'budgets', 'Medium'],
    ['benchmarks/native.ts', 'benchmarks', 'Medium'],
    ['eslint.config.mjs', 'tooling', 'Medium'],
    ['tsconfig.type-tests.json', 'tooling', 'Medium'],
    ['scripts/pr/ready.ts', 'agent-tooling', 'Medium'],
    ['src/match/README.md', 'source-docs', 'Low'],
    ['src/eslint/__typecheck__/rules.ts', 'tests', 'Low'],
    ['type-tests/match.ts', 'tests', 'Low'],
    ['examples/reducer.ts', 'docs', 'Low'],
    ['README.md', 'docs', 'Low'],
  ])('rates %s as %s (%s)', (filePath, key, risk) => {
    expect(classifyArea(filePath)).toMatchObject({ key, risk })
  })

  it('rates package.json by the fields that changed', () => {
    const risk = (before: string, after: string) => classifyPackageJsonChange(changedPackageFields(before, after)).risk

    expect(risk('{"scripts":{}}', '{"scripts":{"a":"b"}}')).toBe('Medium')
    expect(risk('{"devDependencies":{}}', '{"devDependencies":{"a":"1"}}')).toBe('Medium')
    expect(risk('{"exports":{}}', '{"exports":{".":"x"}}')).toBe('High')
    expect(risk('{"files":[]}', '{"files":["dist"]}')).toBe('High')
    expect(risk('{"description":"a"}', '{"description":"b"}')).toBe('Low')
    expect(risk('{}', 'not json')).toBe('High')
  })
})

describe('blast radius benchmark deltas', () => {
  const TYPES_BEFORE = JSON.stringify({ '7': { scenarios: [{ name: 'matchBy', instantiations: 1000, ms: 10 }] } })
  const TYPES_AFTER = JSON.stringify({ '7': { scenarios: [{ name: 'matchBy', instantiations: 1100, ms: 10 }] } })

  it('flattens numbers by dotted path and names array items by their name', () => {
    expect(numericLeaves(JSON.parse(TYPES_BEFORE))).toEqual(
      new Map([
        ['7.scenarios.matchBy.instantiations', 1000],
        ['7.scenarios.matchBy.ms', 10],
      ]),
    )
    expect(numericLeaves([1, { a: 2 }])).toEqual(
      new Map([
        ['0', 1],
        ['1.a', 2],
      ]),
    )
  })

  it('lists only the metrics that changed, largest change first', () => {
    expect(resultDeltas('{"a":100,"b":10,"c":1}', '{"a":101,"b":20,"c":1,"d":5}')).toEqual([
      { after: 5, before: undefined, metric: 'd' },
      { after: 20, before: 10, metric: 'b' },
      { after: 101, before: 100, metric: 'a' },
    ])
  })

  it('renders a table per result file and the runtime log from the gate', () => {
    const lines = renderBenchmarkDeltas({
      base: 'main',
      files: [
        { current: TYPES_AFTER, path: 'benchmarks/results/types.json', previous: TYPES_BEFORE },
        { current: '{"x":1}', path: 'benchmarks/results/bundle.json', previous: '{"x":1}' },
      ],
      runtimeLog: 'ratio matchBy vs ts-pattern: 0.82\n',
    }).join('\n')

    expect(lines).toContain('### Type, bundle and runtime deltas vs `main`')
    expect(lines).toContain('`benchmarks/results/types.json`: 1 metric(s) changed, largest +10.0%')
    expect(lines).toContain('| `7.scenarios.matchBy.instantiations` | 1,000 | 1,100 | +10.0% |')
    expect(lines).toContain('`benchmarks/results/bundle.json`: no change.')
    expect(lines).toContain('ratio matchBy vs ts-pattern: 0.82')
  })

  it('says when results are not generated yet, unreadable, or the gate ran no runtime check', () => {
    const lines = renderBenchmarkDeltas({
      base: 'main',
      files: [{ path: 'a.json' }, { current: 'nope', path: 'b.json' }],
      runtimeLog: undefined,
    })

    expect(lines).toContain('- `a.json`: not generated yet.')
    expect(lines).toContain('- `b.json`: could not be read as JSON.')
    expect(lines).toContain('- Runtime: the gate ran no runtime benchmark check.')
  })

  it('reports new and removed metrics', () => {
    const lines = renderBenchmarkDeltas({
      base: 'main',
      files: [{ current: '{"a":0,"b":3}', path: 'r.json', previous: '{"a":2,"c":0}' }],
      runtimeLog: undefined,
    })

    expect(lines).toEqual(expect.arrayContaining(['| `b` | — | 3 | new |', '| `c` | 0 | — | removed |']))
  })

  it('summarizes each result file in one line for the PR body', () => {
    expect(benchmarkSummary([{ current: '{"a":2}', path: 'r.json', previous: '{"a":1}' }])).toEqual([
      '- `r.json`: 1 metric(s) changed, largest +100.0%',
    ])
  })
})
