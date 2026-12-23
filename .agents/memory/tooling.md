# Tooling

Facts about the contributor toolchain (Bun, TypeScript versions, ESLint, pnpm in smokes) and the `src`/`gh` forge split. Load it when a script, check, lint run or forge command behaves unexpectedly, or before touching `package.json` scripts, tsconfigs or the PR scripts.

## `lint:only` reads `dist/`

`bun run lint:only` runs type-aware ESLint over every `.ts` file, and the benchmarks (`benchmarks/native-*.ts`, `benchmarks/compare-ts-pattern-*.ts`) and `scripts/smoke-exports.ts` import the built package from `../dist/`. In a fresh worktree there is no `dist/`, so those imports do not resolve and the `no-unsafe-*` rules fail on them. Run `bun run build` once first (`bun run lint` does it for you). `bun run test:docs` needs `dist/` too: it compiles the shipped skill's code blocks against it.

## `typescript@latest` is the native 7.x compiler

npm's `latest` tag for `typescript` moved to 7.x, the native (Go) compiler, which has no JavaScript API. Everything that imports `typescript` as a library stays on 6.0.x: typescript-eslint, the editor-DX tests (language service) and `scripts/validate-docs.ts`. `scripts/check-diagnostics.ts` runs the 6.0 `tsc` too, until the diagnostics lane moves to 7.x (ADR 0004). So `typescript` is pinned to 6.0.3, and `typescript-7` (`npm:typescript@7.1.2`) provides the native `tsc` at `node_modules/typescript-7/bin/tsc` for the 7.x lanes (ADR 0003, ADR 0004). Never set `typescript` back to `latest`.

## pnpm refuses a project that pins Bun

`package.json` has `packageManager: bun@…`. pnpm started through corepack refuses to run in a directory whose `packageManager` names another tool. Consumer smokes and the `qa` scratch project therefore run outside the repository, and the `qa` project uses npm. pnpm stays covered as a consumer by `bun run smoke:package-manager -- pnpm` in CI, which installs the tarball in a temporary directory.

## ESLint imports the local rules as `.ts`

ESLint runs as `bun --bun eslint`, so `eslint.config.mjs` imports `eslint-rules/local-plugin.ts` directly, with no build step. Running plain `eslint` under Node fails on that import.

## Forge split: what works through `src`

Spike on a throwaway issue (#46) and draft PR (#47), both closed, with `src` logged in as the maintainer:

- `src repo view` fails inside a clone whose only remote is GitHub. Pass `-R OpenWaggle/ts-match` to every `src` call, or add the Source remote.
- Through `src`, landing on GitHub with the same number: `src issue create`, `src issue comment`, `src issue edit --add-label` (a label missing on GitHub is created there), `src issue close` (`--reason` is not supported), `src pr view`, `src pr edit --body-file` (the body syncs), `src pr comment` (syncs), `src pr ready` (the GitHub PR leaves draft), `src pr close`.
- `src pr create --draft --base main --head <branch>` needs the head branch on Source: push it to the Source remote `https://source.tanstack.com/@OpenWaggle/ts-match.git` first (a remote named `source`). The forge pushes it on to GitHub. After that, every push to the PR branch goes to the Source remote too: Source wins and force-pushes GitHub's copy of the head branch.
- Source opens the GitHub PR only when its GitHub connection may push the head branch. A branch that changes `.github/workflows/` needs the `workflow` permission; without it the push is refused, the PR exists on Source only and no GitHub Actions run (PR #48). `pr:create` warns about it. Fix: `git push origin HEAD:refs/heads/<branch>`, then `src github-sync open <n> -R OpenWaggle/ts-match`, and from then on push every commit to both remotes.
- Stay on `gh`: checks detail and CI (`src pr checks` mirrors GitHub checks with 0 durations, and `src run view <github run id>` answers "No such CI run"), job logs, per-job reruns and cancels, review threads, reactions, bot review state, and deleting GitHub's head branch (`src pr close --delete-branch` deletes only Source's branch).
