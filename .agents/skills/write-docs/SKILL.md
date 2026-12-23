---
name: write-docs
description: Use before writing or editing README.md, docs/, examples/ or skills/ts-match/: page kinds, numbers behind claims, code blocks that compile, commands.
---

# Write ts-match docs

ts-match has three readers. A person evaluating or using the library reads `README.md`. A downstream coding agent reads the shipped skill `skills/ts-match/` (installed by `ts-match skill install` and read through `ts-match skill print`). A contributor reads `docs/` (`design.md`, `release.md`, `docs/adr/`) and `CONTEXT.md`. A fact lives in one place and the others link to it.

Apply `.agents/skills/unslop/SKILL.md` to everything you write. This skill adds the rules specific to ts-match.

## Pick the page kind

| Kind        | What it is for                                                              | Shape                                                                                                                              |
| ----------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `guide`     | One task: match a union, validate input at a boundary, add the ESLint rules | Says what it is and when to use it, then task headings, short steps and one example each. Links to the reference for every option. |
| `reference` | Exact facts to look up                                                      | One-line intro, then tables or lists: helper, signature, what it matches, the diagnostic it raises. No story.                      |
| `overview`  | How the parts fit                                                           | The model behind `match`, `matchBy`, patterns and exhaustiveness. One diagram at most.                                             |

Today `README.md` is all three at once (about 1,600 lines: quick start, a guide per API, the pattern catalog, diagnostics, the API summary). The target is the split above: the README keeps the pitch, install, quick start and guides; exact catalogs (every `P.*` helper, every subpath export, every diagnostic) move to reference pages that the README links. Move toward it when you touch a section, and do not grow the README with another catalog.

The shipped skill follows the same split. `SKILL.md` is a short guide with a decision table, and each `references/<topic>.md` is reference material printed on demand. A new reference file also needs an entry in `REFERENCE_FILES` in `src/cli/index.ts`, or `ts-match skill print <topic>` cannot reach it.

## Claims need numbers

ts-match sells speed and size, so every performance or size claim names its measurement: "`{ match }` is 8.0 KB gzip" or "the `matchBy` scenario instantiates 1,234 types on TypeScript 7.1", never "lightweight" or "fast types".

- The README's comparison tables between `<!-- benchmarks:types:start -->` and `<!-- benchmarks:types:end -->`, and between `<!-- benchmarks:bundle:start -->` and `<!-- benchmarks:bundle:end -->`, are generated. Regenerate them with `bun run docs:benchmarks`; never edit inside the markers. `bun run docs:benchmarks --check` fails a stale table, and no-cheating reports it as `generated-file`.
- A number outside the tables names the command that produced it and the compiler or runtime version.
- A comparison with ts-pattern states where ts-match is slower or bigger too. `benchmarks/runtime-exceptions.json` lists the runtime scenarios where it still is.

## Code blocks

- Every `ts` block in `skills/ts-match/` compiles against `dist/`: `bun run test:docs` concatenates the blocks of each file into one module and type-checks it. Declare what an example needs (`type Action = …`, `declare const action: Action`) in the block, and import from `@openwaggle/ts-match`, never from `src/` or `dist/`.
- Files in `examples/` compile and run with `bun run test:examples`. Prefer linking a full example there to pasting a long one into the README.
- Use a `text` fence for output, diagnostics and anything that is not TypeScript.
- No casts other than `as const`, and no `switch` in an example. The library exists to replace them.
- Write the code a user would write: strict mode, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`.

## Commands

A reader pastes a whole block, so write each shell block so that pasting it does the right thing:

- One command per block, or commands meant to run together in that order. Alternatives ("run one of these") go in separate blocks with a sentence before each, except the install block, which lists one line per package manager.
- No `$` or `>` prompts and no output. Put the explanation in the sentence before the block, not in a `#` comment.
- Contributor commands are `bun run <script>`. Consumer commands keep every package manager a consumer uses: npm, pnpm, Yarn and Bun.
- Write a placeholder the reader must change in uppercase, such as `VERSION`, and name it in the sentence before the block. Never use angle brackets in a shell block: the shell reads `<` as a redirect.

## Before you finish

1. `bun run test:docs` passes. It checks local links, the shipped skill's frontmatter and reference files, the description length of every skill, and compiles the shipped skill's code blocks (run `bun run build` first in a fresh worktree).
2. `bun run test:examples` passes when you touched `examples/`.
3. `bun run docs:benchmarks --check` passes when you touched the README's comparison sections or anything they measure.
4. Every fact the page had before is still in the docs. Check signatures, defaults, diagnostics text and limits against `src/` and `diagnostics/`, not memory.
5. A public API change updates `README.md` and `skills/ts-match/` in the same PR (the `release` skill says why).
