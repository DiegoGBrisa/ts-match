# MEMORY.md

Durable ts-match project memory: technical facts a later agent needs and cannot read off the code. Personal or cross-repository preferences do not belong here.

This file is an index. Load only the `.agents/memory/<topic>.md` files whose trigger matches the task.

## Topics

- [`tooling`](.agents/memory/tooling.md): a script, lint run or forge command misbehaves; before touching `package.json` scripts, tsconfigs, the TypeScript pins, or `src`/`gh` calls in the PR scripts.
- [`type-performance`](.agents/memory/type-performance.md): before changing `src/types/`, a public generic, `benchmarks/types/` or type budgets, or when reading an old `bench:types` number.
- [`packaging`](.agents/memory/packaging.md): before changing exports, subpaths, module-level code or bundle budgets, or comparing size with ts-pattern.
- [`runtime-dispatch`](.agents/memory/runtime-dispatch.md): before changing `src/runtime/`, builders, `.cases(...)`, runtime budgets or the ts-pattern exceptions list.
- [`release-and-ci`](.agents/memory/release-and-ci.md): before touching `.github/workflows/`, release scripts, or where CI, releases and PRs live (GitHub vs Source).

## Adding memory

- Add a finding to the topic file it belongs to, under a heading that names it. Do not add findings to this index.
- Add a topic only when it has an entry and no existing one fits: create `.agents/memory/<topic>.md` with a title and a short summary of what it covers and when to load it, and add one line here. Planned topics: `diagnostics`, `temporal`, `agent-surface`.
- `bun run check:repository-standards` caps this index at 2,000 o200k tokens and each topic file at 12,000. Split a topic that reaches its cap instead of trimming facts.
- Memory changes in the same PR as the code it describes (ADR 0005). Source agent memories are not used.
