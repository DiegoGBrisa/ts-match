# ADR 0003: Bun for the contributor toolchain, Node for consumers

## Status

Accepted

## Context

Contributors used pnpm for installs and `tsx` for 19 TypeScript scripts, while the published package promises Node 20+, ESM with CommonJS, and zero runtime dependencies. OpenWaggle's agent tooling (PR scripts, check runner, no-cheating, hooks) runs on Bun, and we want one way to install, run scripts and run hooks. A compiled Bun binary of the `ts-match` CLI was also considered.

## Decision

- Bun is the contributor toolchain: `bun install` with `bun.lock`, `bun scripts/<name>.ts` for every repository script, `bun --bun vitest` in the local dev loop. `.bun-version` and `packageManager` pin the version.
- CI keeps running Vitest on Node 20, 22 and 24 (and Node 26 for native Temporal). Bun's JavaScriptCore runtime is not what consumers run, so CI on Bun alone would stop testing V8 behaviour, the CommonJS build loaded with `require`, and Node's Temporal.
- The published package does not change: Node 20+, zero runtime dependencies, installable with npm, pnpm, Yarn and Bun. pnpm stays as a consumer under test (`smoke-package-manager`), not as the repository's package manager.
- Publishing stays on `npm publish --provenance`; `bun publish` does not produce npm provenance.
- No compiled CLI binary. The CLI's job is to install the skill version that matches the installed package, which a self-contained binary cannot know; the npm `bin` already works through `npx`, `pnpm exec` and `bunx`.
- Dev dependencies are pinned exactly. `typescript` (6.0.x) serves the JavaScript API (typescript-eslint, editor-DX tests, diagnostics); `typescript-7` serves `tsc` lanes on the native compiler.

## Consequences

- ESLint runs on Bun (`bun --bun eslint`) and imports the local rules as `.ts` files directly.
- Revisit the binary only if the CLI grows commands that run outside a project.
