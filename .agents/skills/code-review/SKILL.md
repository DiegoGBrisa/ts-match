---
name: code-review
description: Use when reviewing a PR, branch or local diff in ts-match: correctness, public API and type-level regressions, diagnostics, performance budgets, tests, docs.
---

# Code review

Review for bugs first. Summaries are secondary.

## Workflow

1. Load `AGENTS.md`, `.agents/standards.md`, `.agents/verification.md`, `CONTEXT.md`, and the `MEMORY.md` index (then only the `.agents/memory/` topics the diff touches). Read the ADRs under `docs/adr/` that cover the area.
2. Inspect the diff and the dirty tree, and note the exact head SHA (`git rev-parse HEAD`). Treat unrelated local changes as someone else's work.
3. Run `bun run check:no-cheating` and `bun run check:changed` once. They print the mechanical findings for the changed files, each naming its ESLint rule, check or `no-cheating/<kind>`. Report what they find; spend your own effort on the rules no tool checks.
4. Run the bundled analyzers when useful:

```bash
python3 .agents/skills/code-review/scripts/pr_analyzer.py --base origin/main --include-untracked
python3 .agents/skills/code-review/scripts/code_quality_checker.py --base origin/main --include-untracked
```

`python3 .agents/skills/code-review/scripts/review_report_generator.py --base origin/main --include-untracked` writes a markdown scaffold from both.

5. Use `CONTEXT.md` terms (Matcher, Pattern, Branch, Case, Tag, Property path) before generic style preferences.
6. Run or recommend the narrowest checks from `.agents/verification.md`. For a diff in `src/types/` or a public generic, load `.agents/skills/type-performance/SKILL.md` and compare `bun run bench:types` before and after.
7. Check each finding against the code before you report it: read the surrounding file, the callers and the tests. Drop anything you cannot point to.

## Review priorities

1. Public API compatibility and export stability (`standards.md#public-api`).
2. Runtime matching correctness, edge cases and error behaviour.
3. Type-level behaviour: exhaustiveness, narrowing, selected handler payloads, and agreement with runtime semantics.
4. Performance: type instantiations, bundle size and runtime ratios against their budgets (`standards.md#type-performance`, `#runtime-performance`, `#bundle`). A regression above the budget, or one `/ready` reports against `main`, is at least P2 (ADR 0004).
5. `ts-match:` diagnostics: readable, actionable, covered by fixtures (`standards.md#diagnostics`).
6. Missing or weak runtime tests, type tests, diagnostic fixtures, docs, examples or the shipped skill.
7. ESM and CommonJS packaging, Node 20+, zero runtime dependencies (`standards.md#compatibility`).
8. Maintainability that makes future matcher behaviour harder to reason about (`standards.md#architecture`).

The repository-specific checks live in `.agents/standards.md`; cite the section a finding breaks.

## Independent review

For a review that must be independent (the `ready` skill, or any review of work you wrote), spawn a Hive Worker from the `reviewer` Agent definition (`.agents/agents/reviewer.md`) instead of reviewing yourself. It follows this skill with fresh context, cites what each finding breaks, and never edits.

## Output contract

- Findings first, grouped P0, P1, P2, P3. Say "no findings" for a severity with none.
- One finding per item, with file and line, the impact, and the smallest fix:

```text
P1 src/match-by/cases.ts:40 [standards.md#public-api] The object case map now accepts a broad
string discriminant; the type said it was rejected. Impact: a typo in a case key compiles and the
case never runs.
```

- Cite in brackets what the finding breaks: an ESLint rule (`[import-x/no-cycle]`), a check (`[bench:types:check]`) or no-cheating kind (`[no-cheating/cast]`), or a standards section (`[standards.md#diagnostics]`). A finding that breaks none of them uses `[none]` and says why it matters.
- No style opinions the standards do not hold.
- If there are no findings, say so and list residual risks and checks you could not run.
- Keep the summary short. End with the line `reviewed-sha: <full sha of the head you reviewed>`.

## Severity

- `P0`: broken package publication, a release blocker, or a published artifact that fails to install or import.
- `P1`: a high-probability functional bug, a public API break without `!`, a type-system regression users rely on (narrowing, exhaustiveness, selections), or a major runtime regression. A regression that only some setups trigger is still P1.
- `P2`: a moderate correctness, diagnostic, test, packaging, performance-budget, architecture or maintainability issue.
- `P3`: a minor improvement, clarity issue or polish.

## References

- `references/code_review_checklist.md`
- `references/coding_standards.md`
- `references/common_antipatterns.md`
