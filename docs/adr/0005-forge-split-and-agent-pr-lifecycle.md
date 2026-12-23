# ADR 0005: GitHub primary with a Source split, and an agent-run PR lifecycle

## Status

Accepted

## Context

ts-match lives on GitHub (`OpenWaggle/ts-match`) and syncs to TanStack Source with the same numbers. The global agent instructions say to use `src` for any repository that exists on Source, but CI, release-please and npm provenance run on GitHub Actions, and Source's synced copy has no GitHub job logs, no per-job reruns and no live review state. We also adopted OpenWaggle's `/pr`, `/ready` and `/babysit` process and its project memory.

## Decision

- GitHub stays primary. Releases, tags, CI and npm provenance stay on GitHub Actions.
- Forge actions split by what they touch: **`src`** for work items and the PR itself (issues, labels, issue comments, opening draft PRs, viewing, body edits, PR comments, marking ready, closing); **`gh`** for anything GitHub Actions or GitHub reviewers produce (checks detail, job logs, per-job reruns and cancels, review threads, reactions and bot review state, deleting GitHub branches, releases). A spike on throwaway issue #46 and draft PR #47 confirmed each `src` action lands on GitHub with the same number. It also showed two requirements: every `src` call passes `-R OpenWaggle/ts-match` (the clone's only remote is GitHub), and a PR's head branch is pushed to the Source remote, because Source opens the GitHub PR from its own branch and from then on overwrites GitHub's copy of that branch. The results live in the `tooling` memory topic.
- Links to PRs and issues point at Source; links to releases and Actions runs stay on GitHub.
- Agents own the PR lifecycle through `/pr` (atomic Conventional Commits, push with hooks, draft PR), `/ready` (fresh-context reviewer Workers until review converges, gate, evidence, ready) and `/babysit` (CI and review comments until convergence). Invoking one approves the commits and pushes it makes on the current branch; nothing else. Agents never merge or force push, except a lease push that replays their own `ow/*` branch.
- The PR scripts are a plain-TypeScript port of OpenWaggle's `scripts/pr/` (no Effect). They decode GitHub JSON with ts-match patterns imported from the last published release through the `ts-match-stable` dev alias, so a branch that breaks the matcher cannot break the tools that ship its fix.
- Project memory lives in the repository (`MEMORY.md` and `.agents/memory/`), changes in the same PR as the code it describes, and is reviewed with it. Source agent memories are not used: they live outside git, cannot follow a branch, and need a Source login to read.

## Consequences

- Moving CI and releases to Source becomes possible once Source CI can publish to npm with provenance; that move would replace `scripts/pr/github.ts` and get its own ADR.
