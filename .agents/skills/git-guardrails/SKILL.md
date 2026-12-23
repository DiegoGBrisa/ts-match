---
name: git-guardrails
description: Use when setting up or changing git safety for agents (hooks, command filters, the lease push) or when a guardrail blocks a push, reset, clean or hook skip.
---

# Git guardrails

Git safety policy for agentic coding tools. This skill does not install hooks by default; adapt the policy to the current tool only when explicitly asked.

## Blocked without explicit approval

- `git push`, including force pushes.
- `git reset --hard`.
- `git clean -f`, `git clean -fd`, or equivalent deletes.
- `git branch -D` or destructive branch deletion.
- Broad `git checkout .`, `git restore .`, or pathless restore commands.
- Unstaging, reverting, or overwriting work not created by the current agent turn.
- Rewriting history or amending commits without explicit approval.

Invoking `/pr`, `/ready` or `/babysit` approves the commits and pushes that skill makes on the current branch, and nothing else.

## Setup workflow

1. Identify the agentic coding tool and its enforcement point.
2. Translate the blocked-command list into that tool's hook, command filter, MCP policy, shell wrapper, or runtime command interceptor.
3. Keep escape hatches that require explicit approval from the user.
4. Test each blocked command with a harmless dry-run or simulated command payload.
5. Document the installed mechanism and how to update it.

## Tool-agnostic fallback

When a tool has no hook or filter support, keep the policy in `AGENTS.md` and `.agents/standards.md`, and rely on review plus repository checks. Do not invent fragile shell wrappers without maintainer approval.

## In this repository

`.pi/extensions/git-guardrails.ts` enforces the hook-skip and force-push part of this policy for Pi and OpenWaggle Sessions, without a prompt; the rules and their fixtures live in `scripts/agent-guardrails/`. Add a fixture to the tests in `scripts/agent-guardrails/__tests__/` for every new bypass you find. The pre-push hook refuses, for everyone, a push that drops commits from a ref outside `refs/heads/ow/`, deletions included, and runs `bun run verify` on every other push. The guardrail also blocks deleting a remote branch other than an `ow/*` one (`--delete`, `-d`, `:ref`, `--prune`).

### Replaying your own PR branch onto main

A big PR keeps its number and review history when main moves: rebase your own `ow/*` PR branch onto `origin/main` and push it to the same branch with a lease naming the remote sha you replayed:

```bash
git push --force-with-lease=ow/<branch>:<expected-sha> [--force-if-includes] source HEAD:ow/<branch>
```

The guardrail allows only that form, written out (no alias, `git -c` or `GIT_CONFIG_*`). Every destination must be `ow/…` or `refs/heads/ow/…`, each lease must name one of them with a hex sha, and `--force`, `-f`, `--mirror`, a `+refspec` or a lease with no sha stay blocked. Never rewrite `main` or a branch you did not create. Then re-review only what the replay changed: `git range-diff origin/main <expected-sha> HEAD`.

A PR opened through `src` has its head branch on the Source remote, and Source overwrites GitHub's copy of it, so push the replay to `source`. Push it to `origin` as well, with the same lease, only when Source cannot push the branch to GitHub (a change to `.github/workflows/`; the `tooling` memory topic has the details), and push to `source` first.
