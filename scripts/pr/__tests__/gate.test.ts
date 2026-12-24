import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderBlastRadius } from '../blast-radius.js'
import { definedScripts, gateCommands, gateLogPath, gateScripts, runGateScripts } from '../gate.js'

const TODAY = new Set(['check', 'pack:check', 'bench:runtime:check', 'bench:types:check', 'bench:bundle:check'])
const WITHOUT_RUNTIME = new Set(['check', 'pack:check'])

function gate(scripts: readonly string[], failing?: string) {
  const ran: string[] = []
  const passed = runGateScripts(scripts, (script) => {
    ran.push(script)
    return script === failing
      ? { logPath: gateLogPath(script), seconds: 1, passed: false, error: new Error('x') }
      : { logPath: gateLogPath(script), seconds: 1, passed: true }
  })
  return { ran, passed }
}

/** The bullets of the "### Verification" section that `pr:ready` publishes in the PR. */
function publishedVerification(commands: readonly string[], ...changedPaths: string[]) {
  const { report } = renderBlastRadius({
    benchmarks: { base: 'main', files: [], runtimeLog: undefined },
    changedFiles: changedPaths.map((path) => ({ path, status: 'M' })),
    gateCommands: commands,
    headSha: 'a'.repeat(40),
    packageJson: {},
    range: 'a...b',
  })
  const section = report.split('### Verification').at(1) ?? ''
  return section
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.replace(/^- /, ''))
}

const RELEASE_BULLETS = [
  'A `feat` or `fix` title, or `!` for a breaking public API or type change (release-please)',
  'Consumer-scenario QA with the `qa` agent (packed tarball, strict consumer tsconfig)',
]

describe('the pr:ready gate', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs check, pack:check and the runtime budget check; check already runs the type and bundle budgets', () => {
    expect(gateScripts(TODAY)).toEqual({
      scripts: ['check', 'pack:check', 'bench:runtime:check'],
      skipped: [],
    })
  })

  it('skips a gate step whose script package.json does not define', () => {
    expect(gateScripts(WITHOUT_RUNTIME)).toEqual({ scripts: ['check', 'pack:check'], skipped: ['bench:runtime:check'] })
  })

  it('reads the defined scripts from package.json', () => {
    expect(definedScripts('{"name":"x","scripts":{"check":"a","pack:check":"b"}}')).toEqual(
      new Set(['check', 'pack:check']),
    )
    expect(() => definedScripts('{"scripts":{"check":1}}')).toThrow(/package.json shape/)
  })

  it('keeps colons out of log file names', () => {
    expect(gateLogPath('bench:runtime:check')).toBe('.tmp/pr/gate-bench-runtime-check.log')
  })

  it('runs every script in order when each passes', () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect(gate(['check', 'pack:check'])).toEqual({ ran: ['check', 'pack:check'], passed: true })
  })

  it('stops at the first script that fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect(gate(['check', 'pack:check'], 'check')).toEqual({ ran: ['check'], passed: false })
  })

  // The PR body must not claim a command the gate did not run.
  it('publishes exactly the commands it runs', () => {
    const commands = gateCommands(gateScripts(TODAY).scripts)
    expect(publishedVerification(commands, 'README.md')).toEqual([
      ...commands,
      'Docs review against `.agents/skills/write-docs/SKILL.md`',
    ])
    expect(publishedVerification(commands, 'scripts/pr/cli.ts')).toEqual(commands)
  })

  it.each([
    { path: 'src/runtime/core.ts', bullets: RELEASE_BULLETS },
    {
      path: 'src/types/index.ts',
      bullets: [...RELEASE_BULLETS, 'TypeScript range lanes (`bun run test:type:compat`, CI)'],
    },
    {
      path: 'diagnostics/exhaustive.ts',
      bullets: ['Readable `ts-match:` diagnostics (`bun run test:diagnostics` expectations reviewed)'],
    },
    {
      path: 'skills/ts-match/SKILL.md',
      bullets: [...RELEASE_BULLETS, 'Skill eval: a fresh agent that sees only the installed `skills/ts-match` skill'],
    },
    { path: 'src/match/__tests__/match.test.ts', bullets: [] },
  ])('publishes the commands and the advisory bullets for $path', ({ path, bullets }) => {
    expect(publishedVerification(['bun run check'], path)).toEqual(['bun run check', ...bullets])
  })
})
