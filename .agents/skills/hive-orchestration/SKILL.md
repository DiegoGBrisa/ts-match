---
name: hive-orchestration
description: Use before spawning a Worker or splitting work between explorer, implementer, reviewer and qa: which Agent definition and workspace fit, and how work returns.
---

# Hive orchestration

How a parent Session runs Workers in this repository. The parent is usually the Queen. An `implementer` that splits its task is a parent too, and these rules apply to it.

The parent keeps the plan, the conversation with the maintainer, and every commit on the PR branch. It checks each result itself before it builds on it.

## Roles

The definitions live in `.agents/agents/`. Spawn with `agent: "<name>"`.

| Role          | Use it to                                                                           | Model  | Edits code | May spawn |
| ------------- | ----------------------------------------------------------------------------------- | ------ | ---------- | --------- |
| `explorer`    | Find where and how something works, with `file:line` evidence                       | Haiku  | No         | No        |
| `implementer` | Build one scoped change with its tests                                              | Opus   | Yes        | Any role  |
| `reviewer`    | Review a diff against `.agents/standards.md`, P0 to P3                              | Sonnet | No         | No        |
| `qa`          | Use the packed branch as a consumer would: types, diagnostics, ESM/CJS, ESLint, CLI | Sonnet | No         | No        |

There is no planner, docs writer, test writer or debugger role. Planning needs the maintainer, so the parent does it. The others are an `implementer` whose task names a skill: `write-docs`, `tdd`, `diagnose` or `type-performance`.

`implementer` runs on Claude Opus 5.5 (`anthropic/claude-opus-5-5`), which the maintainer chose. Other roles use only Sonnet (`anthropic/claude-sonnet-5-5`) and Haiku (`anthropic/claude-haiku-5-5`), never Opus unless the maintainer asks.

Pass `model` on a spawn only when the maintainer asks for another model, or for a short review of a few commits, which runs the `reviewer` on `anthropic/claude-haiku-5-5`.

## Before you spawn

Do the work yourself when briefing a Worker would take longer than the work. A Worker starts with none of your conversation, and an implementer is a Claude Opus 5.5 Session.

The definition carries the role, so the objective holds only the task:

- the goal, and how you will judge it done;
- the files or areas it covers, and the ones it must leave alone;
- decisions already made, with the ADR, doc or maintainer answer that made them;
- the skills to load;
- for an implementer, the workspace line from the next section.

## Pick the workspace for each spawn

|                            | `share-parent`               | `new-worktree`                               |
| -------------------------- | ---------------------------- | -------------------------------------------- |
| Sees your uncommitted work | Yes                          | No, it starts from a ref                     |
| Its edits                  | Land in your checkout        | Stay on its branch until you bring them over |
| Start cost                 | None                         | `bun install` in the new worktree            |
| Checks and tests           | Run against everyone's edits | Isolated                                     |

Use `share-parent` for one implementer at a time, for work that builds on uncommitted changes, and for an `explorer`, `reviewer` or `qa` that must see the current tree.

Use `new-worktree` for implementers that run in parallel when their files could overlap or their checks would break each other, and for a task that becomes its own branch and PR. Commit or hand over what it needs first, because it will not see your uncommitted work.

Two implementers may share a checkout only when their files are disjoint and no contract between them is still changing. Land the shared contract first, for example a public type both sides use or a script name in `package.json`. Then check `hive` `delegations_conflicts` for overlapping claims.

A fresh worktree has no `dist/`. `bun run lint:only`, `bun run test:docs` and the type benchmarks read it, so run `bun run build` first.

End every implementer task with one of these lines:

> Workspace: you share my checkout. Do not commit.

> Workspace: your own worktree from `<ref>`. Commit locally, never push, report the SHA.

## Bring the work back

Work from `share-parent` is already in your tree.

Work from a worktree comes back through the commit the implementer reports. Bring it into your checkout as a patch, so it joins your tree the way shared work does: uncommitted, with the index untouched and your own uncommitted edits kept.

```bash
git diff --binary "$(git merge-base HEAD <sha>)" <sha> | git apply
```

Add `-- <path>` to the diff to take part of the work. When a hunk lands on lines you changed, the patch stops and changes nothing: apply the rest with `--exclude=<path>` and merge that file by hand from `git show <sha>:<path>`, since you see every piece. `git cherry-pick --no-commit <sha>` gives conflict markers instead, but it stages what it picks and refuses to start while a file the commit touches has uncommitted changes.

Never push a Worker's branch. The commits on the PR branch are the ones the `pr` skill makes with the maintainer's approval.

## After a Worker submits

1. Read the result, then the diff. The summary is the Worker's account of the diff.
2. Run `bun run check:changed` and the covering tests on the combined tree yourself. "Tests pass" in a result is a claim, and pieces built apart have only been tested apart.
3. Spawn `qa` when the change touches what a consumer sees: public types, exports, `ts-match:` diagnostics, the ESLint rules, the CLI or the shipped skill. Its result must end with `scratch: removed`.
4. Leave full review rounds to the `ready` skill, which reviews the PR's exact head. Spawn a `reviewer` earlier only for a risky piece such as a type-level rewrite, a change to public exports or a budget change. A review is stale after the next commit.
5. Accept the Delegation, or send it back with `delegation_request_revision` and feedback the Worker can act on without your context.

A Worker in `needs_attention` is waiting for an answer. Give it one when an ADR, a doc or `CONTEXT.md` settles the question, and name that source. Otherwise ask the maintainer, as `AGENTS.md` says for decisions.

Wait with `hive` `wait` (`timeoutMs` up to 270000, repeated). Do not poll transcripts.

## Benchmarks in a shared checkout

Runtime benchmarks (`bun run bench:runtime`) measure time, so two of them, or one next to a test run, slow each other and can fail a budget that would pass alone. Run runtime benchmarks when no other Worker in the machine is running tests or builds. Type and bundle benchmarks count instantiations and bytes, so they are safe to run in parallel.

## Splitting below you

An implementer may spawn any role and owns what it spawns. It gives its Workers files that do not overlap, brings their work together, checks the combined result and submits one result. You therefore get one result for each task you hand out. An implementer that another implementer spawned does not split again: it reports how it would cut its piece. Cut tasks so an implementer rarely needs to split, and cut again yourself when one reports that its piece is too big.
