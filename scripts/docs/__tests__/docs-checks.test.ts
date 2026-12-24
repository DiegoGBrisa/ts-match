import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  compileMarkdownModules,
  concatenateBlocks,
  distributionPaths,
  extractTypeScriptBlocks,
} from '../code-blocks.js'
import { parseFrontmatter } from '../frontmatter.js'
import { readReferenceFiles, skillFrontmatterProblems } from '../skills.js'
import { missingLocalLinks } from '../../validate-docs.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

describe('parseFrontmatter', () => {
  it('reads plain, quoted and folded values and skips nested maps', () => {
    const fields = parseFrontmatter(
      [
        '---',
        'name: example',
        "description: 'Use when it''s needed: always.'",
        'folded: >',
        '  one',
        '  two',
        'metadata:',
        '  author: someone',
        '---',
        '# Body',
      ].join('\n'),
    )
    expect(fields?.get('name')).toBe('example')
    expect(fields?.get('description')).toBe("Use when it's needed: always.")
    expect(fields?.get('folded')).toBe('one two')
    expect(fields?.has('author')).toBe(false)
  })

  it('returns undefined without a frontmatter block', () => {
    expect(parseFrontmatter('# Title\n')).toBeUndefined()
  })
})

describe('skillFrontmatterProblems', () => {
  const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n`

  it('accepts a short description that starts with the trigger', () => {
    expect(
      skillFrontmatterProblems('skills/demo', skill('demo', 'Use when demoing.'), { requireUseWhen: true }),
    ).toEqual([])
  })

  it('reports a long description, a missing trigger and a name that differs from the folder', () => {
    const problems = skillFrontmatterProblems('skills/demo', skill('other', 'x'.repeat(161)), { requireUseWhen: true })
    expect(problems).toHaveLength(3)
    expect(problems.join('\n')).toMatch(/does not match its folder/u)
    expect(problems.join('\n')).toMatch(/161 characters/u)
    expect(problems.join('\n')).toMatch(/must start with "Use when"/u)
  })
})

describe('readReferenceFiles', () => {
  it('reads topics and join(...) paths from the CLI source', () => {
    const source = [
      'const REFERENCE_FILES: Readonly<Record<string, string>> = {',
      "  patterns: join('references', 'patterns.md'),",
      "  'match-by': 'references/match-by.md',",
      '}',
    ].join('\n')
    expect([...(readReferenceFiles(source) ?? [])]).toEqual([
      ['patterns', 'references/patterns.md'],
      ['match-by', 'references/match-by.md'],
    ])
  })

  it('returns undefined when the CLI has no REFERENCE_FILES', () => {
    expect(readReferenceFiles('const OTHER = {}')).toBeUndefined()
  })
})

describe('code blocks', () => {
  const markdown = [
    '# Doc',
    '',
    '```ts',
    'const a: number = 1',
    '```',
    '',
    '```text',
    'not code',
    '```',
    '',
    '```typescript',
    'const b: string = a',
    '```',
  ].join('\n')

  it('extracts ts and typescript blocks with the line their code starts on', () => {
    expect(extractTypeScriptBlocks(markdown)).toEqual([
      { line: 4, code: 'const a: number = 1' },
      { line: 12, code: 'const b: string = a' },
    ])
  })

  it('maps compiler errors back to the markdown line', () => {
    const blocks = extractTypeScriptBlocks(markdown)
    expect(concatenateBlocks(blocks).sourceLines.slice(0, 1)).toEqual([4])
    const errors = compileMarkdownModules([{ file: 'doc.md', blocks }], {})
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/^doc\.md:12: Type 'number' is not assignable to type 'string'/u)
  })

  it('maps the package and its subpaths to dist declarations', () => {
    const paths = distributionPaths(ROOT)
    expect(paths['@openwaggle/ts-match']).toEqual([path.join(ROOT, 'dist/index.d.ts')])
    expect(paths['@openwaggle/ts-match/match-by']).toEqual([path.join(ROOT, 'dist/match-by/index.d.ts')])
  })

  it('compiles a block that imports the built package', () => {
    const blocks = [
      { line: 1, code: "import { match } from '@openwaggle/ts-match'\nconst n: number = match(1).otherwise(() => 2)" },
    ]
    expect(compileMarkdownModules([{ file: 'doc.md', blocks }], distributionPaths(ROOT))).toEqual([])
  })
})

describe('missingLocalLinks', () => {
  it('ignores external links and anchors, and reports missing files', () => {
    expect(missingLocalLinks('[a](https://x.dev) [b](#top) [c](./nope.md) [d](README.md)', ROOT)).toEqual(['./nope.md'])
  })
})
