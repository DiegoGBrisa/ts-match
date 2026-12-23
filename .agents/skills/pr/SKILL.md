---
name: pr
description: Use on /pr or when asked to commit, push and open a PR. Makes atomic Conventional Commits, pushes to Source with hooks, opens a draft via bun run pr:create.
---

# PR

Turn the current branch's work into atomic commits, push it, and open a draft PR (against `main` unless another base is named).

## Rules

- Invoking `/pr` approves committing and pushing this branch and opening one draft PR for it. It approves nothing else: no merge, no ready toggle.
- Commit subjects are Conventional Commits (`type(scope): subject`, types `feat fix docs test chore refactor perf ci build revert`). `scripts/check-conventional-commits.ts` is the policy.
- Hooks always run. Never pass `--no-verify` or set `HUSKY=0`. When a hook fails, fix the cause and commit or push again. When the cause is outside the branch (a flaky test the diff does not touch, the network, the machine), stop and report it with the failing output.
- Create the PR only through `bun run pr:create`, never `src pr create` or `gh pr create` directly. The wrapper always opens a draft. Its base is `main` unless `--base` names another branch. It requires a body file built from `.github/pull_request_template.md`, checks the title, pushes the branch to the Source remote, then runs `src pr create --draft`.
- The PR title becomes the squash commit subject, and release-please reads that subject to pick the version bump, so the title must describe the whole change. A change to `src/`, `skills/ts-match/`, or the `exports` or `files` of `package.json` ships to npm: it needs a `feat` or `fix` title, or `!` for a breaking change to the public API or its types (see `docs/release.md#commit-messages`). `pr:create` refuses any other title for such a change.
- Forge split (ADR 0005): the branch, the PR, its body and its comments go through TanStack Source (`src`, the `source` git remote); checks, job logs, reruns and review threads stay on GitHub (`gh`). Push the PR branch to the `source` remote, never only to `origin`: Source pushes it on to GitHub and overwrites GitHub's copy of the branch. Link PRs and issues with their Source URL, `https://source.tanstack.com/@OpenWaggle/ts-match/pull/<n>`.
- Force pushes are refused, with no prompt and no override: the `pre-push` hook rejects a push that drops commits from the remote, and `.pi/extensions/git-guardrails.ts` blocks `--force` and its variants. Fix history with a new commit. The one exception: when main moves, replay your own `ow/*` branch onto it and lease-push the same branch (git-guardrails skill), so the PR keeps its number and reviews.

## Workflow

1. Inspect the branch:

   ```bash
   git status --short --branch
   git diff --stat
   git log --oneline origin/main..HEAD
   ```

2. On `main`, stop and ask for a branch name.
3. Group the uncommitted changes into atomic commits, one logical change each. Leave out work you did not make. If ownership is unclear, ask.
4. Commit each group: `git add <paths>` then `git commit -m "<subject>"`. Re-check `git status --short` after each one.
5. Push to Source: `git push -u source <branch>`, or `git push` when the upstream is already `source/<branch>`. `pr:create` adds the `source` remote (`https://source.tanstack.com/@OpenWaggle/ts-match.git`) when it is missing and pushes for you if you skip this step; `src auth setup-git` gives git the login it needs. The pre-push hook runs `bun run verify` (static checks and the unit tests the branch affects); do not run it again by hand. CI runs every lane on the pushed head.
6. Write the body to a file in the session scratch directory, starting from `.github/pull_request_template.md`. Keep every `##` heading and the blast-radius markers. Fill in the summary, the release notes when users can see the change (the title becomes this change's `CHANGELOG.md` line; add a note only when users need more, such as an upgrade step), the links (`Fixes #<n>` or `Part of #<n>`), and the validation you ran. Pass an absolute path: `bun run` starts in the repository root.
7. Create the draft:

   ```bash
   bun run pr:create -- --title "<conventional subject>" --body-file "<absolute path>"
   ```

   If it warns that the PR is on Source only, follow the printed steps: push the branch to `origin` as well, run `src github-sync open <n>`, and push later commits to both remotes. Until then GitHub runs no CI for the PR.

   Other `pr create` flags (`--label`, `--reviewer`, `--fixes <n>`) pass through. On failure, read the `pr:create:` message, fix the cause and run it again. If `src` itself failed, check `src pr list --head <branch> -R OpenWaggle/ts-match` before retrying so you do not open a second PR.

8. Report the commits, the push and hook result, the draft PR as its Source link, and anything still unverified. The next step is `/ready` once the work is done.
