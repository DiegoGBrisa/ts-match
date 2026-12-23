/**
 * The performance gates (ADR 0004). Each runs a package.json script the performance tooling owns;
 * a step whose script does not exist yet is skipped and named in the summary line. They read the
 * runner's build, so the scripts must not rebuild or clean `dist` themselves. The runtime gate runs
 * alone, after every other step, so its timings see a quiet machine.
 */
import { packageScript } from './step-helpers.js'
import type { CheckStep } from './step-model.js'

const PERFORMANCE_INPUTS = ['src/**', 'benchmarks/**', 'scripts/**', 'package.json', 'bun.lock', 'tsconfig*.json']

export const PERFORMANCE_STEPS: readonly CheckStep[] = [
  {
    id: 'bench-types',
    summary: 'type instantiation budgets per TypeScript major (benchmarks/type-budgets.json)',
    commands: [packageScript('bench:types:check')],
    requiresScript: 'bench:types:check',
    dependsOn: ['build'],
    inputs: PERFORMANCE_INPUTS,
    findings: 'generic',
    hint: 'bun run bench:types:check; get under the budget, never raise it without a stated reason',
  },
  {
    id: 'bench-bundle',
    summary: 'bundle size budgets (benchmarks/bundle-budgets.json)',
    commands: [packageScript('bench:bundle:check')],
    requiresScript: 'bench:bundle:check',
    dependsOn: ['build'],
    inputs: PERFORMANCE_INPUTS,
    findings: 'generic',
    hint: 'bun run bench:bundle:check; get under the budget, never raise it without a stated reason',
  },
  {
    id: 'docs-benchmarks',
    summary: 'generated benchmark results and README tables are current',
    commands: [packageScript('docs:benchmarks', '--check')],
    requiresScript: 'docs:benchmarks',
    dependsOn: ['build'],
    inputs: [...PERFORMANCE_INPUTS, 'README.md'],
    findings: 'generic',
    hint: 'bun run docs:benchmarks and commit the result; never edit the generated tables by hand',
  },
  {
    id: 'bench-runtime',
    summary: 'runtime ratio budgets and never slower than ts-pattern (runs alone)',
    commands: [packageScript('bench:runtime:check')],
    requiresScript: 'bench:runtime:check',
    dependsOn: ['build'],
    exclusive: true,
    inputs: PERFORMANCE_INPUTS,
    findings: 'generic',
    hint: 'bun run bench:runtime:check on a quiet machine; a ratio over budget is a regression to fix',
  },
]
