import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { parseFrontmatter } from './frontmatter.js'

/** Pi's skills listing, which OpenWaggle shows agents, cuts each description at this length. */
export const MAX_SKILL_DESCRIPTION_LENGTH = 160
export const SHIPPED_SKILL_DIRECTORY = 'skills/ts-match'
export const AGENT_SKILLS_DIRECTORY = '.agents/skills'
export const CLI_SOURCE_FILE = 'src/cli/index.ts'
const SHIPPED_DESCRIPTION_PREFIX = 'Use when'

export interface SkillCheckOptions {
  /** Whether the description must start with "Use when". */
  readonly requireUseWhen: boolean
}

/** Problems with the `name` and `description` frontmatter of the skill in `skillDirectory`. */
export function skillFrontmatterProblems(skillDirectory: string, markdown: string, options: SkillCheckOptions) {
  const file = `${skillDirectory}/SKILL.md`
  const fields = parseFrontmatter(markdown)
  if (fields === undefined) return [`${file}: has no frontmatter block`]
  const problems: string[] = []
  const folder = path.basename(skillDirectory)
  const name = fields.get('name')
  if (name !== folder) problems.push(`${file}: name "${name ?? ''}" does not match its folder "${folder}"`)
  const description = fields.get('description')
  if (description === undefined || description.trim() === '') {
    problems.push(`${file}: has no description`)
    return problems
  }
  if (description.length > MAX_SKILL_DESCRIPTION_LENGTH) {
    problems.push(
      `${file}: description is ${description.length} characters; the skills listing shows ${MAX_SKILL_DESCRIPTION_LENGTH}`,
    )
  }
  if (options.requireUseWhen && !description.startsWith(SHIPPED_DESCRIPTION_PREFIX)) {
    problems.push(`${file}: description must start with "${SHIPPED_DESCRIPTION_PREFIX}"`)
  }
  return problems
}

function stringArguments(call: ts.CallExpression) {
  return call.arguments.flatMap((argument) => (ts.isStringLiteralLike(argument) ? [argument.text] : []))
}

function referencePath(initializer: ts.Expression) {
  if (ts.isStringLiteralLike(initializer)) return initializer.text
  if (ts.isCallExpression(initializer)) return stringArguments(initializer).join('/')
  return undefined
}

function referenceObject(node: ts.Node): ts.ObjectLiteralExpression | undefined {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'REFERENCE_FILES') {
    const initializer = node.initializer
    if (initializer !== undefined && ts.isObjectLiteralExpression(initializer)) return initializer
  }
  return ts.forEachChild(node, referenceObject)
}

/**
 * The topic-to-file map of `REFERENCE_FILES` in the CLI source, read without running the CLI.
 * Each value is `join('references', '<file>.md')` or a string literal, relative to the skill.
 */
export function readReferenceFiles(cliSource: string) {
  const sourceFile = ts.createSourceFile(CLI_SOURCE_FILE, cliSource, ts.ScriptTarget.Latest, true)
  const object = referenceObject(sourceFile)
  const references = new Map<string, string>()
  if (object === undefined) return undefined
  for (const property of object.properties) {
    if (!ts.isPropertyAssignment(property)) continue
    const topic =
      ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name) ? property.name.text : undefined
    const file = referencePath(property.initializer)
    if (topic !== undefined && file !== undefined) references.set(topic, file)
  }
  return references
}

/** Problems with the shipped skill: its frontmatter and every reference file the CLI can print. */
export function shippedSkillProblems(root: string) {
  const directory = path.join(root, SHIPPED_SKILL_DIRECTORY)
  const problems = skillFrontmatterProblems(
    SHIPPED_SKILL_DIRECTORY,
    readFileSync(path.join(directory, 'SKILL.md'), 'utf8'),
    { requireUseWhen: true },
  )
  const references = readReferenceFiles(readFileSync(path.join(root, CLI_SOURCE_FILE), 'utf8'))
  if (references === undefined || references.size === 0) {
    return [...problems, `${CLI_SOURCE_FILE}: REFERENCE_FILES not found or empty`]
  }
  for (const [topic, file] of references) {
    if (!existsSync(path.join(directory, file))) {
      problems.push(
        `${CLI_SOURCE_FILE}: REFERENCE_FILES topic "${topic}" names ${SHIPPED_SKILL_DIRECTORY}/${file}, which does not exist`,
      )
    }
  }
  return problems
}

/** Problems with the frontmatter of every `.agents/skills/<id>/SKILL.md`. */
export function agentSkillProblems(root: string) {
  const directory = path.join(root, AGENT_SKILLS_DIRECTORY)
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const relative = `${AGENT_SKILLS_DIRECTORY}/${entry.name}`
      const skillFile = path.join(root, relative, 'SKILL.md')
      if (!existsSync(skillFile)) return [`${relative}: has no SKILL.md`]
      return skillFrontmatterProblems(relative, readFileSync(skillFile, 'utf8'), { requireUseWhen: false })
    })
}
