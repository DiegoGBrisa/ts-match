# ts-match agent standards

`AGENTS.md` is the entrypoint; this file holds the repository's rules. Each rule ends with what enforces it, in parentheses:

- an ESLint rule, by its name in `eslint.config.mjs` (`@typescript-eslint/no-explicit-any`, `local/no-non-const-assertions`). Local rules live in `eslint-rules/rules/`;
- a check, by the `bun run` script that runs it (`check:architecture`, `bench:types:check`). `bun scripts/check/run.ts --list` shows how `check` and `verify` group them;
- a no-cheating kind (`no-cheating/cast`), reported by `bun run check:no-cheating` for a change since `origin/main`;
- an ADR (`ADR 0004`);
- `review only`, when nothing mechanical checks it and the `reviewer` has to.

A review finding cites the same thing in brackets: `[@typescript-eslint/no-explicit-any]`, `[bench:types:check]`, `[no-cheating/budget]`, or the section here (`[standards.md#type-performance]`).

## Enforcement

| Section             | Enforced by                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Type safety         | ESLint (`@typescript-eslint/*`, `local/*`), `typecheck:only`, `no-cheating/tsconfig`, `no-cheating/cast`                |
| Public API          | `smoke:exports`, `check:package-contents`, `pack:check`, `test:type`, review                                            |
| Type performance    | `bench:types:check`, `test:type:compat` (CI), `no-cheating/budget`, ADR 0004                                            |
| Runtime performance | `bench:runtime:check`, `no-cheating/budget`, `no-cheating/only-shrinks`, ADR 0004                                       |
| Bundle              | `bench:bundle:check`, `check:zero-runtime-deps`, `no-cheating/budget`, ADR 0004                                         |
| Diagnostics         | `test:diagnostics`, `no-cheating/negative-assertion`                                                                    |
| Architecture        | `check:architecture`, `import-x/no-cycle`, ADR 0001                                                                     |
| Compatibility       | CI Node 20/22/24/26 lanes, `test:type:compat` (CI), `smoke:package-manager`, ADR 0003                                   |
| Testing             | `test`, `test:coverage` thresholds, `no-cheating/test`                                                                  |
| Dependencies        | `check:zero-runtime-deps`, `bun audit --prod`, review                                                                   |
| Git                 | husky hooks, `check:commits`, `.pi/extensions/git-guardrails.ts`                                                        |
| No cheating         | `check:no-cheating`                                                                                                     |
| Docs and memory     | `test:docs`, `docs:benchmarks --check`, `no-cheating/generated-file`, `check:repository-standards`, `skills-lock` check |

## Type safety

- TypeScript stays `strict`, with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax`. A tsconfig change may only check more files and more strictly (`typecheck:only`, `no-cheating/tsconfig`).
- No type assertions other than `as const`, in source, tests, benchmarks and scripts (`@typescript-eslint/consistent-type-assertions`, `local/no-non-const-assertions`, `@typescript-eslint/no-unsafe-type-assertion`). `as any`, `as unknown as` and `as never` outside type-test folders are also `no-cheating/cast`.
- No `any` and no unsafe flows of it (`@typescript-eslint/no-explicit-any`, `@typescript-eslint/no-unsafe-argument`, `-assignment`, `-call`, `-member-access`, `-return`). No non-null assertions (`@typescript-eslint/no-non-null-assertion`).
- An internal function infers its return type; type the returned value when inference is too wide (`local/prefer-inferred-internal-return-types`).
- Import types at the top of the file with `import type`, never as inline `import()` types (`@typescript-eslint/consistent-type-imports`, `no-restricted-syntax` `TSImportType`).
- No inline suppressions: no `eslint-disable`, `@ts-ignore`, `@ts-nocheck`, and `@ts-expect-error` only in `__typecheck__/`, `type-tests/` and `diagnostics/` (`local/no-rule-bypass-comments`, `no-cheating/suppression`).
- No `switch` in source; use `if` branches or ts-match (`no-restricted-syntax` `SwitchStatement`). Benchmarks may keep `switch` variants to compare dispatch strategies.
- Named constants instead of inline magic numbers outside tests (`local/no-inline-magic-numbers`). No `process.env` outside `scripts/script-utils.ts` (`no-restricted-properties`).
- Scripts decode outside JSON with ts-match patterns imported from `ts-match-stable`, the last published release, never from `src/`, so a branch that breaks the matcher cannot break the tools that ship its fix (ADR 0005, review only).

## Public API

- The public API is what `package.json` `exports` and `bin` reach: the root, `./assertions`, `./errors`, `./eslint`, `./group`, `./match`, `./match-by`, `./patterns`, `./SKILL.md` and the `ts-match` CLI. Renaming, removing or narrowing any of it is a breaking change and ships with `!` in the commit subject (`smoke:exports`, `check:package-contents`, `release` skill).
- Every public helper has runtime tests, type tests, a README entry, an example or doc snippet, and an entry in the shipped skill `skills/ts-match/` (`test:type`, `test:docs`, review only for completeness).
- Runtime semantics and type-level semantics agree: a value the types accept matches at runtime the way the types say, for patterns, selections, promise builders, `matchBy` paths, grouped cases, partial cases and fallbacks (review only, backed by `test` and `test:type`).
- Public errors keep their classes and fields: `NonExhaustiveMatchError`, `PatternMismatchError` with `mismatchPath` and `reason` (review only).
- Public names follow `CONTEXT.md`: Matcher, Pattern, Branch, Case, Discriminant, Tag, Property path (review only).

## Type performance

Fast types are part of the product (ADR 0004).

- Every new public type pattern ships with a consumer scenario under `benchmarks/types/` and a budget per compiler major in `benchmarks/type-budgets.json` (`bench:types:check`, ADR 0004).
- A scenario's instantiation count stays within its budget on TypeScript 6 and 7 (`bench:types:check`). Raising a budget needs a stated reason in the change (`no-cheating/budget`).
- Load `.agents/skills/type-performance/SKILL.md` before changing anything under `src/types/` or a public generic signature, and measure before and after (review only).
- Recursive types are tail-recursive or depth-bounded, and do not distribute over large unions without need (review only; the skill lists the techniques).

## Runtime performance

- Each runtime scenario keeps its ratio to the handwritten native baseline within `benchmarks/runtime-budgets.json`, gated on the Node 24 lane (`bench:runtime:check`).
- ts-match is not slower than ts-pattern beyond a 5% noise margin in any scenario, except those on `benchmarks/runtime-exceptions.json`, a list that only shrinks (`bench:runtime:check`, `no-cheating/only-shrinks`).
- Every change to a runtime hot path (`src/runtime/`, `src/match/`, `src/match-by/`, `src/patterns/` matching code) adds or updates a benchmark scenario (ADR 0004, review only).
- Hot paths avoid per-call allocation: no closures, arrays or object maps rebuilt on every call when they can be built once. The `no-inline-cases-in-loop` ESLint rule exists because an inline `.cases({...})` object costs about 160x native (memory: `runtime-dispatch`, review only).

## Bundle

- The package has zero runtime dependencies (`check:zero-runtime-deps`).
- Each export, subpath, common combination and the whole package stay within `benchmarks/bundle-budgets.json` minified, gzip and brotli; `import {} from '@openwaggle/ts-match'` bundles to 0 bytes (`bench:bundle:check`). Budgets only go down (`no-cheating/budget`).
- Code stays tree-shakable: `sideEffects: false` holds, and no module runs code at import time beyond defining values (`bench:bundle:check`, review only).

## Diagnostics

- A type error a user can hit names the problem in a `ts-match:` message that says what to change (review only, `test:diagnostics`).
- Every diagnostic has a fixture under `diagnostics/` with its expected text (`test:diagnostics`). Removing an `@ts-expect-error` from a type test or diagnostic fixture whose file still exists needs the same change to update the diagnostic expectations (`no-cheating/negative-assertion`).

## Architecture

- Source follows folder-as-module (ADR 0001): each concept is a folder with an `index.ts` seam, tests in `__tests__/`, type tests in `__typecheck__/`, no `_internal/` folder, no same-name file and folder pairs (`check:architecture`).
- New `src/types/*.ts` and `src/shared/*.ts` files need an entry with a reason in `scripts/architecture-policy.ts` (`check:architecture`).
- Cross-concept imports go through the target's `index.ts`, except the narrow exceptions listed in the policy (`check:architecture`). No import cycles (`import-x/no-cycle`).
- Files stay under 300 lines, functions under 120 lines and complexity 15 (`max-lines`, `max-lines-per-function`, `complexity`). Split by responsibility, not by sequence (ADR 0001, review only).
- No `.forEach(...)` and no `for (;;)` (`no-restricted-syntax`).

## Compatibility

- The package runs on Node 20 and later, as ESM and through the CommonJS build in `dist-cjs/`, with npm, pnpm, Yarn and Bun (CI Node 20/22/24 lanes, `pack:check`, `smoke:package-manager`, ADR 0003).
- Types work on every TypeScript version from the floor (6.0.2) to 7.x (`test:type:compat`, CI only). Raising the floor is a breaking change.
- Temporal helpers match real Temporal objects where they exist and match nothing, without throwing, where they do not (`test:temporal-real`, the Node 26, Chromium and Firefox lanes).
- The repository uses Bun; the published package never requires it (ADR 0003, review only).

## Testing

- A change ships with tests at the level that shows the behaviour: runtime tests in `__tests__/`, type tests in `__typecheck__/` or `type-tests/`, diagnostic fixtures in `diagnostics/` (review only).
- Coverage stays above the thresholds in `vitest.config.ts`: 85% lines, functions and statements, 80% branches (`test:coverage`). Lowering them is `no-cheating/budget`.
- No `.skip`, `.only` or `.todo`, and no deleted test, type test or fixture while the code it covers still exists (`no-cheating/test`).
- Run the tests that cover your change before the turn ends and leave them passing (`AGENTS.md`, review only).

## Dependencies

- Adding, removing or upgrading a dependency needs the maintainer's approval (`AGENTS.md`, review only).
- Dev dependencies are pinned exactly (ADR 0003, review only). `typescript` stays on 6.0.x for the JavaScript API; `typescript-7` serves the native compiler (memory: `tooling`).
- No runtime dependencies (`check:zero-runtime-deps`), and no production advisory (`bun audit --prod`).

## Git

- Conventional Commit subjects (`commit-msg` hook, `check:commits`). The type matches what a consumer sees; a breaking change uses `!` (`release` skill).
- Hooks always run: `pre-commit` formats staged files, `commit-msg` checks the subject, `pre-push` refuses dropping commits outside `ow/*` and runs `bun run verify` (`.husky/`, `.pi/extensions/git-guardrails.ts` blocks skipping them).
- No commit, push, reset, clean, checkout or branch deletion without approval, except what `/pr`, `/ready` and `/babysit` do on their branch. Never merge. No force push except the `ow/*` lease push (`AGENTS.md`, git-guardrails skill, `.pi/extensions/git-guardrails.ts`).

## No cheating

A change must not make the repository check less. `bun run check:no-cheating` compares the change with `origin/main` and reports each of these kinds; a finding is fixed in the code, or the change says why the check had to change:

| Kind                 | What it catches                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `suppression`        | A new `eslint-disable`, `@ts-ignore` or `@ts-nocheck` anywhere; a new `@ts-expect-error` outside `__typecheck__/`, `type-tests/` and `diagnostics/`                |
| `negative-assertion` | A removed `@ts-expect-error` in a type test or diagnostic fixture whose file still exists, unless the change updates `diagnostics/` expectations or the line moved |
| `cast`               | `as any`, `as unknown as` or `as never` outside type-test folders                                                                                                  |
| `tsconfig`           | A file no longer type-checked, or a strict flag weakened, in any `tsconfig*.json`                                                                                  |
| `lint-config`        | A rule turned off or to warn, a raised limit, or a new ignore in `eslint.config.mjs` or `.fallowrc.json` without a reason comment                                  |
| `budget`             | A raised type, bundle or runtime budget, or a lowered coverage threshold                                                                                           |
| `test`               | `.skip`, `.only` or `.todo`; a deleted test, type test or fixture whose code still exists                                                                          |
| `only-shrinks`       | An entry added to a list that may only shrink, starting with `benchmarks/runtime-exceptions.json`                                                                  |
| `generated-file`     | README comparison tables that differ from what `bun run docs:benchmarks` generates                                                                                 |

## Docs and memory

- A change that makes a doc, memory topic, skill (the shipped `skills/ts-match/` included) or ADR wrong updates it in the same change (`AGENTS.md`, review only).
- A public API change updates `README.md` and `skills/ts-match/` in the same PR (`release` skill, review only). Every `ts` block in `skills/ts-match/` compiles against `dist/` (`test:docs`).
- Skill descriptions are at most 160 characters and start with the trigger (`test:docs`). Vendored skills match `skills-lock.json` (`skills-lock` check in `check:repository-standards`).
- README benchmark tables are generated (`docs:benchmarks --check`, `no-cheating/generated-file`). Performance claims name their measurement (write-docs skill, review only).
- `MEMORY.md` stays under 2,000 o200k tokens and each `.agents/memory/*.md` under 12,000 (`check:repository-standards`). Memory holds technical facts about ts-match, not personal preferences (review only).
- Decisions go to an ADR through the `grill-with-docs` skill (`AGENTS.md`, review only).
