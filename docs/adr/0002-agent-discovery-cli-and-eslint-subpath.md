# ADR 0002: Agent discovery, skill CLI, and ESLint subpath packaging

## Status

Accepted

## Context

Installing `@openwaggle/ts-match` does not automatically teach coding agents how to use the library: agent harnesses do not auto-scan `node_modules/*/SKILL.md`, `pnpm` v10 blocks `postinstall` scripts by default, and workspace-mutating install hooks hurt trust for a zero-dependency library. Meanwhile, shipping a monolithic 400-line root `SKILL.md` burns ~6.5k–7k tokens on every trigger, and OpenWaggle also wants consumer-facing ESLint rules that steer developers and agents toward idiomatic `ts-match` usage.

## Decision

1. **Zero-side-effect discovery (no `postinstall`).** Never run `postinstall` hooks or mutate user workspaces during install. Instead, embed a concise `@packageDocumentation` decision guide and `SKILL.md` pointer in `dist/index.d.ts` (and subpath `.d.ts` barrels), export `"./SKILL.md"` in `package.json`, and include API + `SKILL.md` guidance in ESLint rule messages alongside the existing `ts-match:` compiler diagnostics.
2. **Progressive-disclosure skill at `skills/ts-match/`.** Move the single canonical skill source from root `SKILL.md` to `skills/ts-match/SKILL.md` (~110–130 lines) plus focused on-demand files under `skills/ts-match/references/`. This cuts default skill load tokens by ~75% and aligns with `npx skills add OpenWaggle/ts-match` without duplicating `SKILL.md` at the repo root.
3. **Opt-in zero-dep `ts-match` CLI.** Ship a tiny zero-dependency CLI binary (`ts-match`) under `src/cli/` supporting `ts-match skill install` (defaults to copying `skills/ts-match/` into `.agents/skills/ts-match/`, with `--target` and `--symlink` options), `ts-match skill print`, and `ts-match skill path`.
4. **ESLint plugin as a subpath (`@openwaggle/ts-match/eslint`).** Ship pure-AST ESLint v9+ flat-config rules (`require-terminal`, `no-inline-cases-in-loop`, `prefer-match-by`, `no-switch`) with `recommended` and `strict` presets under `src/eslint/`. Declare `eslint >= 9` as an optional peer dependency (`peerDependenciesMeta.eslint.optional = true`) so `@openwaggle/ts-match` preserves zero runtime dependencies and requires no separate package install.

## Considered Options

- **`postinstall` auto-symlinking:** Rejected — disabled by default in `pnpm` v10, fails in sandboxes/CI, and creates supply-chain friction.
- **Separate `@openwaggle/eslint-plugin-ts-match` package:** Rejected — adds a second install step and release pipeline, hurting adoption and agent discoverability, whereas pure-AST rules keep the subpath zero-dependency and tree-shaken away from runtime bundles.
- **Monolithic root `SKILL.md`:** Rejected — wastes tokens on rare helpers (`P.temporal.*`, `P.map`/`P.collect`) and weakens rule adherence on common `matchBy` tasks.

## Consequences

- `scripts/architecture-policy.ts` adds `cli` and `eslint` feature folders (with `eslint` as a published subpath) per ADR 0001.
- `package.json` adds `"bin"`, `"./eslint"`, `"./SKILL.md"`, optional `peerDependencies` on `eslint`, and ships `skills/ts-match/` in `"files"`.
- Runtime imports from `@openwaggle/ts-match` remain zero-dependency and unaffected by `/eslint` or the CLI.
