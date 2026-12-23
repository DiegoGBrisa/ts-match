import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ts from 'typescript'
import { isRecord } from '../script-utils.js'

const PACKAGE_NAME = '@openwaggle/ts-match'
const COMPILED_LANGUAGES = new Set(['ts', 'typescript'])
const FENCE = /^```(\S*)\s*$/u
/** A block's code starts on the line after its fence; markdown lines are 1-based. */
const FIRST_CODE_LINE_OFFSET = 2
const SUBPATH_PREFIX = './'

export interface CodeBlock {
  /** 1-based line in the markdown file of the block's first code line. */
  readonly line: number
  readonly code: string
}

/** Every fenced block tagged `ts` or `typescript`, with the line its code starts on. */
export function extractTypeScriptBlocks(markdown: string) {
  const blocks: CodeBlock[] = []
  const lines = markdown.split(/\r?\n/u)
  let open: { language: string; start: number; code: string[] } | undefined
  for (const [index, line] of lines.entries()) {
    const fence = FENCE.exec(line)
    if (open === undefined) {
      if (fence !== null) open = { language: fence[1] ?? '', start: index + FIRST_CODE_LINE_OFFSET, code: [] }
      continue
    }
    if (fence !== null && fence[1] === '') {
      if (COMPILED_LANGUAGES.has(open.language)) blocks.push({ line: open.start, code: open.code.join('\n') })
      open = undefined
      continue
    }
    open.code.push(line)
  }
  return blocks
}

/** One module per markdown file: its blocks in order, and the markdown line of each module line. */
export function concatenateBlocks(blocks: readonly CodeBlock[]) {
  const lines: string[] = []
  const sourceLines: number[] = []
  for (const block of blocks) {
    for (const [offset, line] of block.code.split('\n').entries()) {
      lines.push(line)
      sourceLines.push(block.line + offset)
    }
    lines.push('')
    sourceLines.push(block.line)
  }
  return { text: `${lines.join('\n')}\nexport {}\n`, sourceLines }
}

/** `@openwaggle/ts-match` and each subpath, mapped to its declaration file under `dist/`. */
export function distributionPaths(root: string) {
  const manifest: unknown = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  const exportsField = isRecord(manifest) ? manifest['exports'] : undefined
  const paths: Record<string, string[]> = {}
  if (!isRecord(exportsField)) return paths
  for (const [subpath, target] of Object.entries(exportsField)) {
    const types = isRecord(target) ? target['types'] : undefined
    if (typeof types !== 'string') continue
    const specifier = subpath === '.' ? PACKAGE_NAME : `${PACKAGE_NAME}/${subpath.slice(SUBPATH_PREFIX.length)}`
    paths[specifier] = [path.join(root, types)]
  }
  return paths
}

function compilerOptions(paths: Record<string, string[]>) {
  const options: ts.CompilerOptions = {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts'],
    types: [],
    noEmit: true,
    skipLibCheck: true,
    paths,
  }
  return options
}

export interface MarkdownModule {
  /** Repository-relative markdown file the module came from. */
  readonly file: string
  readonly blocks: readonly CodeBlock[]
}

/** Type-checks each markdown file's blocks as one module; returns `file:line: message` errors. */
export function compileMarkdownModules(modules: readonly MarkdownModule[], paths: Record<string, string[]>) {
  const directory = mkdtempSync(path.join(tmpdir(), 'ts-match-doc-blocks-'))
  try {
    const written = modules.map((module, index) => {
      const { text, sourceLines } = concatenateBlocks(module.blocks)
      const fileName = path.join(directory, `block-${index}.ts`)
      writeFileSync(fileName, text)
      return { fileName, module, sourceLines }
    })
    const program = ts.createProgram(
      written.map((entry) => entry.fileName),
      compilerOptions(paths),
    )
    return ts.getPreEmitDiagnostics(program).map((diagnostic) => {
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
      const entry = written.find((candidate) => candidate.fileName === diagnostic.file?.fileName)
      if (entry === undefined || diagnostic.file === undefined || diagnostic.start === undefined) return message
      const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
      return `${entry.module.file}:${entry.sourceLines[line] ?? 0}: ${message}`
    })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

function markdownFiles(root: string, relative: string): string[] {
  return readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`
    if (entry.isDirectory()) return markdownFiles(root, child)
    return entry.isFile() && entry.name.endsWith('.md') ? [child] : []
  })
}

/** Compiles every `ts` block under `directory` against the built `dist/` declarations. */
export function checkCodeBlocks(root: string, directory: string) {
  const paths = distributionPaths(root)
  const missing = Object.values(paths)
    .flat()
    .filter((file) => !existsSync(file))
  if (missing.length > 0) {
    return [`${directory}: ${path.relative(root, missing[0] ?? '')} is missing; run \`bun run build\` first`]
  }
  const modules = markdownFiles(root, directory)
    .sort()
    .map((file) => ({ file, blocks: extractTypeScriptBlocks(readFileSync(path.join(root, file), 'utf8')) }))
    .filter((module) => module.blocks.length > 0)
  return compileMarkdownModules(modules, paths)
}
