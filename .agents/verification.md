# ts-match verification

Run the narrowest check that covers your change first, then broaden before handoff. Every command is `bun run <script>`; nothing here needs pnpm.

## The check runner

`check`, `verify`, `check:changed`, `lint` and `typecheck` run `scripts/check/run.ts`: a step graph that runs independent steps in parallel, prints one line when everything is green, and for a red step prints its findings, a `fix:` hint and the path of its full log.

```bash
bun run check:changed
bun scripts/check/run.ts --list
bun scripts/check/run.ts --only lint,typecheck
```

- `check:changed`: format, lint and standards on the files changed since `origin/main`. Run it after each round of edits; it takes seconds.
- `verify`: the pre-push gate. Commit policy, format, typecheck, lint, repository standards, no-cheating, only the tests the change affects, and the editor-DX tests (run alone) when source changed.
- `check`: everything, including the type, bundle and runtime budgets. Run it before `/ready`.

A fresh worktree has no `dist/`. `lint:only` resolves the package through `dist/` and `test:docs` compiles the shipped skill against it, so run `bun run build` once first (memory: `tooling`).

## Change kind to checks

| You changed                                            | Run                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Runtime code in `src/`                                 | the covering `bun --bun vitest run <test files>`, then `bun run test`; `bun run bench:runtime:check` for a hot path             |
| Types in `src/types/` or a public signature            | `bun run test:type`, `bun run test:diagnostics`, `bun run bench:types:check`, `bun run test:editor-dx` (type-performance skill) |
| A `ts-match:` diagnostic                               | `bun run test:diagnostics`, `bun run test:type`                                                                                 |
| Public exports, `package.json` `exports` or `files`    | `bun run build`, `bun run smoke:exports`, `bun run pack:check`, `bun run bench:bundle:check`                                    |
| Bundle-affecting code (new imports, module-level code) | `bun run bench:bundle:check`                                                                                                    |
| ESLint rules in `src/eslint/`                          | the rule's tests under `src/eslint/__tests__/`, `bun run test:type`                                                             |
| The CLI in `src/cli/`                                  | its tests, `bun run pack:check` (installs the tarball and runs the bin)                                                         |
| `skills/ts-match/`                                     | `bun run build`, `bun run test:docs`; a `qa` Worker for the skill-eval row when the guidance changed                            |
| `README.md`, `docs/`                                   | `bun run test:docs`; `bun run docs:benchmarks --check` for the comparison sections                                              |
| `examples/`                                            | `bun run test:examples`                                                                                                         |
| Temporal helpers                                       | `bun run test:temporal-real`; CI runs Node 26, Chromium and Firefox                                                             |
| Scripts in `scripts/`                                  | their tests (`bun --bun vitest run scripts/<path>/__tests__`), `bun --bun eslint <files>`                                       |
| `.agents/`, `AGENTS.md`, `MEMORY.md`                   | `bun run test:docs` (skill descriptions), `bun run check:repository-standards` (memory caps, skills lock)                       |
| Release workflow or release scripts                    | `bun run release:preflight` (release skill)                                                                                     |
| Anything before `/ready`                               | `bun run check`, `bun run pack:check`                                                                                           |

Runtime benchmarks measure time. Run `bench:runtime*` when the machine is otherwise idle, not next to a test run or another Worker's build; type and bundle checks count, so they are safe in parallel.

## Git hooks and agent guardrails

Husky runs three hooks from `.husky/`:

- `pre-commit` formats the staged files with Prettier and restages them.
- `commit-msg` rejects a subject that is not a Conventional Commit (`bun run check:commits`).
- `pre-push` refuses a push that drops commits from a ref outside `refs/heads/ow/`, deleting one included, then runs `bun run verify`.

`.pi/extensions/git-guardrails.ts` (rules in `scripts/agent-guardrails/`) blocks agents from skipping the hooks (`--no-verify`, `HUSKY=0`, `core.hooksPath` changes), from force pushing, except the `ow/*` lease push in the git-guardrails skill, and from deleting a remote branch other than an `ow/*` one. When a hook fails, fix what it reports; if the cause is outside the task, stop and report it.

## No cheating

`bun run check:no-cheating` compares the change with `origin/main` and fails when it checks less: new suppressions, removed negative assertions, casts, weaker tsconfig or lint config, raised budgets, skipped or deleted tests, a grown only-shrinks list, or stale generated README tables. The kinds are in `.agents/standards.md#no-cheating`. `verify` and `check` run it.

## CI lanes

CI runs on GitHub Actions (ADR 0005). A PR shows these lanes:

- **Commit messages**: Conventional Commit subjects of the PR's commits.
- **Static checks / Bun**: `bun run check` without the library's Vitest steps (coverage, editor DX), the budgets and the benchmark tables; the scripts' own tests run here on Bun. It also runs the zero-runtime-dependencies check and `bun audit --prod`.
- **Tests / Node 20, 22, 24**: build, `test:coverage` and `test:editor-dx` with Vitest on that Node version, the examples on Node 22 and 24 (type stripping), then the package contents and tarball smoke.
- **TypeScript range / floor, 6, 7**: `bun run test:type:compat` on that lane: type tests, diagnostics and type scenarios on TypeScript 6.0.2, 6.0.x and 7.x.
- **Budgets / types and bundle**: `bench:types:check` on TypeScript 6 and 7, `bench:bundle:check` and `docs:benchmarks --check`.
- **Budgets / runtime / Node 20, 22, 24**: `bench:runtime:check`, which fails only on Node 24 and is report-only on the others.
- **Native Temporal / Node 26, Chromium, Firefox**: Temporal helpers against real Temporal objects.
- **Package smoke / Node 20, 22, 24 × npm, pnpm, Yarn, Bun**: installs the packed tarball with each package manager and imports every subpath.

Read a red lane with `gh run view <run-id> --log-failed`, not through `src` (ADR 0005). The release workflow runs the same validation on the release tag before it publishes (`docs/release.md`).
