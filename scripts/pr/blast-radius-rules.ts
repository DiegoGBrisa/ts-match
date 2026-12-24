export type RiskLevel = 'High' | 'Low' | 'Medium'

export interface ChangedFile {
  readonly path: string
  readonly previousPath?: string
  readonly status: string
}

interface AreaDefinition {
  readonly key: string
  readonly label: string
  readonly matches: (filePath: string) => boolean
  readonly risk: RiskLevel
}

const LOW_RANK = 1
const MEDIUM_RANK = 2
const HIGH_RANK = 3
const RISK_RANK: Record<RiskLevel, number> = { High: HIGH_RANK, Low: LOW_RANK, Medium: MEDIUM_RANK }

export function compareRisk(left: RiskLevel, right: RiskLevel) {
  return RISK_RANK[left] - RISK_RANK[right]
}

function startsWithAny(filePath: string, prefixes: readonly string[]) {
  return prefixes.some((prefix) => filePath.startsWith(prefix))
}

const RELEASE_FILES = new Set([
  '.bun-version',
  '.release-please-manifest.json',
  'bun.lock',
  'bunfig.toml',
  'release-please-config.json',
])
const TOOLING_CONFIG_PATTERN =
  /^(?:tsconfig[^/]*\.json|vitest[^/]*\.ts|eslint\.config\.mjs|\.prettierrc\.json|\.prettierignore|\.fallowrc\.json)$/
const BUDGET_FILE_PATTERN = /^benchmarks\/(?:[^/]*budgets[^/]*|runtime-exceptions)\.json$/
const TEST_PATH_PATTERN = /(?:^|\/)(?:__tests__|__typecheck__)\/|\.(?:test|spec)\.[cm]?tsx?$/
/** Public entry points: the root and each subpath export. */
const ENTRY_POINT_PATTERN = /^src\/(?:[^/]+\/)?index\.ts$/
/** Runtime code on the matching hot path; the rest of `src/` is type-level or builder code. */
const RUNTIME_PATTERN = /^src\/(?:runtime\/|shared\/|promise\/|[^/]+\/runtime\.ts$)/
const AGENT_FILES = new Set(['AGENTS.md', 'CONTEXT.md', 'MEMORY.md', 'skills-lock.json'])
const PROJECT_DOCS = new Set(['CHANGELOG.md', 'CONTRIBUTING.md', 'LICENSE', 'README.md'])

/** First match wins, so the narrow, riskier areas come before the broad ones. */
const AREA_DEFINITIONS: readonly AreaDefinition[] = [
  {
    key: 'tests',
    label: 'Tests, type tests and fixtures',
    risk: 'Low',
    matches: (filePath) =>
      TEST_PATH_PATTERN.test(filePath) || startsWithAny(filePath, ['tests/', 'type-tests/', 'fixtures/']),
  },
  {
    key: 'ci-release',
    label: 'CI, hooks, release and dependency lock',
    risk: 'High',
    matches: (filePath) => RELEASE_FILES.has(filePath) || startsWithAny(filePath, ['.github/', '.husky/']),
  },
  {
    key: 'shipped-skill',
    label: 'Shipped agent skill (skills/ts-match)',
    risk: 'High',
    matches: (filePath) => filePath.startsWith('skills/ts-match/'),
  },
  {
    key: 'diagnostics',
    label: 'Compiler diagnostics',
    risk: 'High',
    matches: (filePath) => filePath.startsWith('diagnostics/'),
  },
  {
    key: 'source-docs',
    label: 'Module READMEs',
    risk: 'Low',
    matches: (filePath) => filePath.startsWith('src/') && filePath.endsWith('.md'),
  },
  {
    key: 'cli',
    label: 'CLI (src/cli)',
    risk: 'High',
    matches: (filePath) => filePath.startsWith('src/cli/'),
  },
  {
    key: 'eslint-plugin',
    label: 'ESLint plugin (src/eslint)',
    risk: 'High',
    matches: (filePath) => filePath.startsWith('src/eslint/'),
  },
  {
    key: 'public-exports',
    label: 'Public entry points',
    risk: 'High',
    matches: (filePath) => ENTRY_POINT_PATTERN.test(filePath),
  },
  {
    key: 'runtime',
    label: 'Runtime hot paths',
    risk: 'Medium',
    matches: (filePath) => RUNTIME_PATTERN.test(filePath),
  },
  {
    key: 'type-level',
    label: 'Type-level and builder code (src)',
    risk: 'High',
    matches: (filePath) => filePath.startsWith('src/'),
  },
  {
    key: 'budgets',
    label: 'Benchmark budgets',
    risk: 'Medium',
    matches: (filePath) => BUDGET_FILE_PATTERN.test(filePath),
  },
  {
    key: 'benchmarks',
    label: 'Benchmarks and results',
    risk: 'Medium',
    matches: (filePath) => filePath.startsWith('benchmarks/'),
  },
  {
    key: 'tooling',
    label: 'Build, lint and test configuration',
    risk: 'Medium',
    matches: (filePath) => TOOLING_CONFIG_PATTERN.test(filePath) || filePath.startsWith('eslint-rules/'),
  },
  {
    key: 'agent-tooling',
    label: 'Agent instructions, skills and scripts',
    risk: 'Medium',
    matches: (filePath) =>
      AGENT_FILES.has(filePath) || startsWithAny(filePath, ['.agents/', '.pi/', 'docs/agents/', 'scripts/']),
  },
  {
    key: 'docs',
    label: 'Docs and examples',
    risk: 'Low',
    matches: (filePath) => PROJECT_DOCS.has(filePath) || startsWithAny(filePath, ['docs/', 'examples/']),
  },
]

const FALLBACK_AREA: AreaDefinition = {
  key: 'other',
  label: 'Other files',
  risk: 'Low',
  matches: () => true,
}

export function classifyArea(filePath: string) {
  return AREA_DEFINITIONS.find((area) => area.matches(filePath)) ?? FALLBACK_AREA
}
