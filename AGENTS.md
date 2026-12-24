# AGENTS.md

`@openwaggle/ts-match` is a zero-dependency TypeScript pattern-matching library (`match`, `matchBy`, `P`, `isMatching`, `assertMatching`, ESLint rules, a skill CLI) for Node 20+, ESM and CommonJS.
Performance is the product: type instantiations, bundle size and runtime speed have budgets that fail CI (ADR 0004).

## Start here

1. Run `git status --short --branch`. Uncommitted work you did not make belongs to someone else; never overwrite, revert or unstage it.
2. For non-trivial work, read the `MEMORY.md` index, then only the `.agents/memory/` topics whose trigger matches.
3. Load `.agents/standards.md` before changing code and `.agents/verification.md` to choose checks.
4. Read `CONTEXT.md` and the ADRs in `docs/adr/` before architecture, API or planning work.
5. Load `.agents/skills/type-performance/SKILL.md` before writing type-level code (`src/types/`, public generics).

## Commands

Use `bun` only: `bun install`, `bun run <script>`, `bunx <bin>`. Consumers still install with npm, pnpm, Yarn or Bun.

```bash
bun run check:changed    # format, lint, standards on changed files: after each edit
bun run verify           # pre-push gate: commits, typecheck, lint, no-cheating, affected tests
bun run check            # everything, budgets included
bun run test             # runtime tests; bun --bun vitest run <file> for one file
bun run test:type        # type tests
bun run test:diagnostics # ts-match: compiler diagnostics
bun run bench:types      # type instantiations per scenario; bench:types:check gates
bun run bench:bundle     # bundle sizes; bench:bundle:check gates
bun run bench:runtime    # runtime ratios; bench:runtime:check gates
bun run pack:check       # build, pack, smoke the tarball
```

## Rules

- Do not commit, push, reset, clean, check out or delete branches without the maintainer's approval for that action. `/pr`, `/ready` and `/babysit` approve the commits and pushes they make on their branch. Never merge. Never force push, except the lease push that replays your own `ow/*` branch (git-guardrails skill).
- Hooks always run; never skip them.
- Load `.agents/skills/hive-orchestration/SKILL.md` before spawning a Worker.
- When a product, API, architecture or process decision is needed, run the `grill-with-docs` skill instead of deciding alone.
- Add, remove or upgrade a dependency only with approval; pin it exactly.
- A change that makes a doc, memory topic, skill (the shipped `skills/ts-match/` included) or ADR wrong updates it in the same change.
- After changing code, run the tests that cover it and leave them passing.

## Forge

GitHub (`OpenWaggle/ts-match`) is primary and syncs to TanStack Source with the same numbers (ADR 0005). CI, releases and npm provenance run on GitHub Actions, so the work splits:

- `src -R OpenWaggle/ts-match` for issues and for opening, viewing, editing, commenting on and readying PRs. A PR's head branch must be pushed to the Source remote first, and later pushes go there too.
- `gh` for checks, job logs, reruns, review threads, reactions, branch deletion on GitHub and releases: Source has no Actions logs or live review state.

Link PRs and issues as `https://source.tanstack.com/@OpenWaggle/ts-match/pull/<n>` (or `/issues/<n>`); keep GitHub links for releases and Actions runs. Project memory is `MEMORY.md` and `.agents/memory/`, not Source agent memories. Details: `tooling` memory topic.

## Agent skills

- Issue tracker: GitHub Issues through `src` (`docs/agents/issue-tracker.md`).
- Triage labels: the default mattpocock/skills vocabulary (`docs/agents/triage-labels.md`).
- Domain docs: single context, root `CONTEXT.md` plus `docs/adr/` (`docs/agents/domain.md`).
