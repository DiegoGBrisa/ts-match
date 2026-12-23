/**
 * The check step graph: every step `bun run check` and `bun run verify` run, what each depends on,
 * and the files it reads.
 *
 * To add a step, append one `CheckStep` here (or in ./performance-steps.ts) and its id to the gate
 * lists in `GATES`. The runner (`./run.ts`) handles parallelism, logs, the timing report and the
 * failure output; a step only declares its commands, dependencies, inputs and how its failures read.
 */
import { PERFORMANCE_STEPS } from './performance-steps.js'
import {
  FORMAT_CONFIG,
  LINT_CONFIG,
  STANDARDS_IMPLEMENTATION,
  TYPESCRIPT_INPUTS,
  bunScript,
  eslint,
  prettier,
  tsc,
  tscEmit,
} from './step-helpers.js'
import type { CheckGate, CheckStep } from './step-model.js'
import { TEST_STEPS } from './test-steps.js'

const BUILD_STEP: CheckStep = {
  id: 'build',
  summary: 'compile src to dist (ESM) and dist-cjs (CommonJS) once for the steps that read them (cached)',
  commands: [
    ['rm', '-rf', 'dist', 'dist-cjs'],
    tscEmit('tsconfig.build.json'),
    tscEmit('tsconfig.cjs.json'),
    bunScript('scripts/write-cjs-package-json.ts'),
  ],
  inputs: [
    'src/**',
    'tsconfig.json',
    'tsconfig.build.json',
    'tsconfig.cjs.json',
    'package.json',
    'bun.lock',
    'scripts/write-cjs-package-json.ts',
    'scripts/script-utils.ts',
  ],
  cache: { outputs: ['dist/index.js', 'dist/index.d.ts', 'dist-cjs/index.js', 'dist-cjs/package.json'] },
  findings: 'tsc',
  hint: 'bun run build',
}

const STATIC_STEPS: readonly CheckStep[] = [
  {
    id: 'commits',
    summary: 'Conventional Commits on this branch since origin/main',
    commands: [bunScript('scripts/check-conventional-commits.ts', 'origin/main')],
    inputs: [],
    findings: 'generic',
    hint: 'reword the listed commits (git rebase -i); see docs/release.md#commit-messages',
  },
  {
    id: 'architecture',
    summary: 'folder-as-module source architecture and package export targets (ADR 0001)',
    commands: [bunScript('scripts/check-architecture.ts')],
    inputs: ['src/**', 'package.json', 'scripts/check-architecture.ts', 'scripts/architecture-*.ts'],
    findings: 'generic',
    hint: 'bun run check:architecture',
  },
  {
    id: 'format',
    summary: 'prettier --check (.prettierignore decides the files)',
    commands: [prettier('--check', '.')],
    inputs: ['**'],
    changedFiles: {
      files: ['**'],
      fullRunOn: FORMAT_CONFIG,
      command: (files) => prettier('--check', '--ignore-unknown', ...files),
    },
    findings: 'generic',
    hint: 'bun run format (the pre-commit hook formats staged files)',
  },
  BUILD_STEP,
  {
    id: 'lint',
    summary: 'type-aware ESLint with the local rules over every TypeScript file',
    commands: [eslint('**/*.ts')],
    // Type-aware rules read the benchmarks, which import the built package.
    dependsOn: ['build'],
    inputs: ['**/*.ts', ...LINT_CONFIG],
    changedFiles: {
      files: ['**/*.ts'],
      fullRunOn: LINT_CONFIG,
      command: (files) => eslint('--no-warn-ignored', ...files),
    },
    findings: 'lines',
    hint: 'fix the code (rule-bypass comments are banned); bun run lint:fix applies autofixes',
  },
  {
    id: 'typecheck',
    summary: 'tsc over tsconfig.json (src, tests, scripts, .pi/extensions)',
    commands: [tsc('tsconfig.json')],
    // Scripts import benchmark modules, and those import the built package.
    dependsOn: ['build'],
    inputs: TYPESCRIPT_INPUTS,
    findings: 'tsc',
    hint: 'bun run typecheck:only',
  },
  {
    id: 'typecheck-benchmarks',
    summary: 'tsc over the benchmark projects',
    commands: [tsc('tsconfig.benchmarks.package.json'), tsc('tsconfig.benchmarks.dispatch.json')],
    // The benchmarks import the built package (`../dist/index.js`).
    dependsOn: ['build'],
    inputs: TYPESCRIPT_INPUTS,
    findings: 'tsc',
    hint: 'bun run typecheck:benchmarks',
  },
  {
    id: 'type-tests',
    summary: 'type-level tests (tsconfig.type-tests.json)',
    commands: [tsc('tsconfig.type-tests.json')],
    inputs: TYPESCRIPT_INPUTS,
    findings: 'tsc',
    hint: 'bun run test:type',
  },
  {
    id: 'diagnostics',
    summary: 'diagnostic fixtures fail with the expected ts-match: messages',
    commands: [bunScript('scripts/check-diagnostics.ts')],
    inputs: ['src/**', 'diagnostics/**', 'tsconfig*.json', 'scripts/check-diagnostics.ts'],
    findings: 'generic',
    hint: 'bun run test:diagnostics',
  },
  {
    id: 'smoke-exports',
    summary: 'built package exports and declarations',
    commands: [bunScript('scripts/smoke-exports.ts')],
    dependsOn: ['build'],
    inputs: ['src/**', 'package.json', 'scripts/smoke-exports.ts'],
    findings: 'generic',
    hint: 'bun run build && bun run smoke:exports',
  },
  {
    id: 'docs',
    summary: 'README and docs links',
    commands: [bunScript('scripts/validate-docs.ts')],
    // The skill's code blocks compile against dist/index.d.ts.
    dependsOn: ['build'],
    inputs: ['**/*.md', 'scripts/validate-docs.ts'],
    findings: 'generic',
    hint: 'bun run test:docs',
  },
  {
    id: 'examples',
    summary: 'examples validate, typecheck and run',
    commands: [
      bunScript('scripts/validate-examples.ts'),
      tsc('tsconfig.examples.json'),
      bunScript('scripts/run-examples.ts'),
    ],
    dependsOn: ['build'],
    inputs: ['examples/**', 'src/**', 'tsconfig*.json', 'scripts/validate-examples.ts', 'scripts/run-examples.ts'],
    findings: 'generic',
    hint: 'bun run test:examples',
  },
  {
    id: 'no-cheating',
    summary: 'no change since origin/main checks less: suppressions, casts, tsconfig, lint config, budgets, tests',
    commands: [bunScript('scripts/no-cheating/run.ts')],
    // The generated-file kind runs `docs:benchmarks --check`, which reads dist/.
    dependsOn: ['build'],
    inputs: ['**'],
    findings: 'lines',
    hint: 'fix the code instead of checking less; bun run check:no-cheating',
  },
  {
    id: 'repository-standards',
    summary: 'project memory caps and ADR numbering (scripts/standards)',
    commands: [bunScript('scripts/standards/run.ts')],
    inputs: ['**'],
    changedFiles: {
      files: ['**'],
      fullRunOn: STANDARDS_IMPLEMENTATION,
      command: (files) => bunScript('scripts/standards/run.ts', ...files),
    },
    findings: 'lines',
    hint: 'bun run check:repository-standards; each message names the rule to follow',
  },
]

export const STEPS: readonly CheckStep[] = [...STATIC_STEPS, ...TEST_STEPS, ...PERFORMANCE_STEPS]

const CHECK_STEPS = STEPS.map((step) => step.id).filter(
  (id) => id !== 'commits' && id !== 'test-affected' && id !== 'editor-dx-affected',
)

const FAST_STEPS = ['format', 'lint', 'typecheck', 'repository-standards', 'no-cheating']

export const GATES: readonly CheckGate[] = [
  {
    id: 'check',
    summary: 'full local verification: static checks, every test tier, performance gates',
    steps: CHECK_STEPS,
  },
  {
    id: 'verify',
    summary:
      'pre-push: commit policy, format, lint, typecheck, standards, no-cheating, affected tests, editor DX when source changed',
    steps: ['commits', ...FAST_STEPS, 'test-affected', 'editor-dx-affected'],
  },
]
