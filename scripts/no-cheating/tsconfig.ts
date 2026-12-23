/**
 * `tsconfig`: a tsconfig change may make type checking stricter, never weaker. When any
 * `tsconfig*.json` changed, every tsconfig is parsed twice with the TypeScript API, once with the
 * base texts and once with the current ones, over today's files. A file that some tsconfig checked
 * and none checks now is a finding, and so is a strictness flag weakened in a tsconfig that exists
 * in both (strict-family flags read through `strict` as TypeScript does).
 */
import path from 'node:path'
import ts from 'typescript'
import type { Finding } from './findings.js'

export const TSCONFIG_FILE = /(?:^|\/)tsconfig[^/]*\.json$/u

/** Flags where `true` checks more; strict-family flags default to `strict`. */
const STRICT_FAMILY = [
  'noImplicitAny',
  'strictNullChecks',
  'strictFunctionTypes',
  'strictBindCallApply',
  'strictPropertyInitialization',
  'strictBuiltinIteratorReturn',
  'noImplicitThis',
  'useUnknownInCatchVariables',
  'alwaysStrict',
]
const STRICTER_WHEN_TRUE = [
  'strict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noImplicitReturns',
  'noFallthroughCasesInSwitch',
  'noImplicitOverride',
  'noPropertyAccessFromIndexSignature',
  'noUnusedLocals',
  'noUnusedParameters',
  'forceConsistentCasingInFileNames',
  'verbatimModuleSyntax',
  'isolatedModules',
  'noUncheckedSideEffectImports',
]
/** Flags where `true` checks less. */
const LOOSER_WHEN_TRUE = ['skipLibCheck', 'skipDefaultLibCheck', 'allowUnreachableCode', 'allowUnusedLabels', 'noCheck']

export interface TsconfigCheckInput {
  readonly root: string
  /** Files changed since the base, deleted ones included. */
  readonly changed: readonly string[]
  /** Files in the working tree now. */
  readonly files: readonly string[]
  readonly before: (file: string) => Promise<string | undefined>
}

interface ParsedConfig {
  readonly options: ts.CompilerOptions
  readonly fileNames: readonly string[]
}

function parseConfig(root: string, file: string, texts: ReadonlyMap<string, string | undefined>) {
  const absolute = path.join(root, file)
  const readFile = (name: string) => {
    const relative = path.relative(root, name).split(path.sep).join('/')
    return texts.has(relative) ? texts.get(relative) : ts.sys.readFile(name)
  }
  const text = readFile(absolute)
  if (text === undefined) return undefined
  const json = ts.parseConfigFileTextToJson(absolute, text)
  const host: ts.ParseConfigHost = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    readDirectory: (directory, extensions, excludes, includes, depth) =>
      ts.sys.readDirectory(directory, extensions, excludes, includes, depth),
    fileExists: (name) => readFile(name) !== undefined,
    readFile,
  }
  const parsed = ts.parseJsonConfigFileContent(json.config, host, path.dirname(absolute), undefined, absolute)
  const config: ParsedConfig = {
    options: parsed.options,
    fileNames: parsed.fileNames.map((name) => path.relative(root, name).split(path.sep).join('/')),
  }
  return config
}

function flag(options: ts.CompilerOptions, name: string) {
  const value: unknown = options[name]
  if (STRICT_FAMILY.includes(name)) return value === undefined ? options.strict === true : value === true
  return value === true
}

/** Flags of one tsconfig that check less now than at the base. */
function weakenedFlags(before: ParsedConfig, after: ParsedConfig) {
  return [
    ...[...STRICT_FAMILY, ...STRICTER_WHEN_TRUE]
      .filter((name) => flag(before.options, name) && !flag(after.options, name))
      .map((name) => `${name} turned off`),
    ...LOOSER_WHEN_TRUE.filter((name) => !flag(before.options, name) && flag(after.options, name)).map(
      (name) => `${name} turned on`,
    ),
  ]
}

function checkedFiles(configs: ReadonlyMap<string, ParsedConfig | undefined>) {
  return new Set([...configs.values()].flatMap((config) => config?.fileNames ?? []))
}

async function parseAll(input: TsconfigCheckInput, configs: readonly string[]) {
  const changedConfigs = input.changed.filter((file) => TSCONFIG_FILE.test(file))
  const baseTexts = new Map(
    await Promise.all(changedConfigs.map(async (file) => [file, await input.before(file)] as const)),
  )
  const before = new Map(configs.map((file) => [file, parseConfig(input.root, file, baseTexts)]))
  const after = new Map(configs.map((file) => [file, parseConfig(input.root, file, new Map())]))
  return { before, after }
}

export async function tsconfigFindings(input: TsconfigCheckInput) {
  const changedConfigs = input.changed.filter((file) => TSCONFIG_FILE.test(file)).sort()
  const location = changedConfigs[0]
  if (location === undefined) return []
  const configs = [...new Set([...input.files.filter((file) => TSCONFIG_FILE.test(file)), ...changedConfigs])]
    .filter((file) => !file.includes('node_modules/'))
    .sort()
  const { before, after } = await parseAll(input, configs)
  const present = new Set(input.files)
  const checkedNow = checkedFiles(after)
  const dropped = [...checkedFiles(before)].filter((file) => present.has(file) && !checkedNow.has(file)).sort()
  const findings: Finding[] = dropped.map((file) => ({
    file: location,
    id: 'tsconfig',
    message: `${file} is no longer type-checked by any tsconfig; a tsconfig change may only check more`,
  }))
  for (const file of configs) {
    const old = before.get(file)
    const now = after.get(file)
    if (old === undefined || now === undefined) continue
    for (const weakened of weakenedFlags(old, now)) {
      findings.push({ file, id: 'tsconfig', message: `${weakened}; a tsconfig change may only check more` })
    }
  }
  return findings
}
