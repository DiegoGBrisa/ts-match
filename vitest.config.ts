import { configDefaults, defineConfig } from 'vitest/config'

const COVERAGE_HIGH_WATERMARK = 85
const BRANCH_COVERAGE_WATERMARK = 80
/**
 * The repository scripts use Bun APIs (ADR 0003), so their tests run only on Bun
 * (`bun --bun vitest run scripts/`, the check runner's `scripts-tests` step). On Node, Vitest
 * runs the library tests alone.
 */
const ON_BUN = typeof process.versions.bun === 'string'

export default defineConfig({
  test: {
    exclude: ON_BUN ? configDefaults.exclude : [...configDefaults.exclude, 'scripts/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/__tests__/**',
        'src/**/__typecheck__/**',
        'src/cli/bin.ts',
        'src/group/token.ts',
        'src/index.ts',
        'src/patterns/token.ts',
      ],
      thresholds: {
        lines: COVERAGE_HIGH_WATERMARK,
        functions: COVERAGE_HIGH_WATERMARK,
        branches: BRANCH_COVERAGE_WATERMARK,
        statements: COVERAGE_HIGH_WATERMARK,
      },
    },
  },
})
