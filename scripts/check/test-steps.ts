/**
 * The steps that run tests: editor DX, coverage over the library tiers, the scripts' own tests, and
 * for `verify` the tests the branch's changes affect.
 */
import { bunScript, bunVitest, nodeVitest, vitest } from './step-helpers.js'
import type { CheckStep } from './step-model.js'

export const TEST_STEPS: readonly CheckStep[] = [
  {
    id: 'editor-dx',
    summary: 'TypeScript language-service completions and hovers (Vitest)',
    commands: [vitest('run', 'editor-dx.test.ts')],
    // Language-service completions take ~25 s alone but exceed the 60 s test timeout when they share
    // the machine with lint and typecheck, so this step runs alone after the parallel steps.
    exclusive: true,
    inputs: ['src/**', 'tsconfig*.json', 'vitest.config.ts'],
    findings: 'vitest',
    hint: 'bun run test:editor-dx',
  },
  {
    id: 'coverage',
    summary: 'library tests with V8 coverage thresholds (Node)',
    commands: [nodeVitest('run', '--config', 'vitest.coverage.config.ts', '--coverage')],
    inputs: ['src/**', 'tests/**', 'vitest*.config.ts'],
    findings: 'vitest',
    hint: 'bun run test:coverage; rerun one file with bun --bun vitest run <file>',
  },
  {
    id: 'scripts-tests',
    summary: 'tests of the repository scripts, hooks and guardrails (Bun)',
    commands: [bunVitest('run', 'scripts/')],
    // Some script tests read the built package (the docs checks compile against dist).
    dependsOn: ['build'],
    inputs: ['scripts/**', '.pi/**', '.husky/**', 'vitest.config.ts'],
    findings: 'vitest',
    hint: 'bun --bun vitest run scripts/',
  },
  {
    id: 'test-affected',
    summary: 'tests affected by the changes since the merge base with origin/main',
    commands: [bunScript('scripts/check/affected-unit-tests.ts')],
    // The affected tests can include script tests that compile against dist/, which build recreates.
    dependsOn: ['build'],
    // Any file can change which tests run, and so can the merge base: never cached.
    inputs: ['**'],
    findings: 'vitest',
    hint: 'rerun one file: bun --bun vitest run <file>; everything: bun run check',
  },
  {
    id: 'editor-dx-affected',
    summary: 'editor-DX tests when source or a whole-tier file changed since the merge base, run alone',
    commands: [bunScript('scripts/check/affected-unit-tests.ts', '--editor-dx')],
    // Same reason as editor-dx: the language-service tests time out next to lint and typecheck.
    exclusive: true,
    inputs: ['**'],
    findings: 'vitest',
    hint: 'bun run test:editor-dx',
  },
]
