# Changelog

All notable changes to ts-match are documented in this file.

This project follows [Semantic Versioning](https://semver.org/) and uses Conventional Commits with release-please for releases after `1.0.0`.

## [1.8.1](https://github.com/OpenWaggle/ts-match/compare/v1.8.0...v1.8.1) (2026-12-24)


### Bug Fixes

* **check:** build before running the affected tests ([c3ba451](https://github.com/OpenWaggle/ts-match/commit/c3ba451717f8cb96567dfda451f39808646c2ec6))
* **check:** describe the editor-DX split, cache the build on script-utils, and pin both in tests ([6ad6ecf](https://github.com/OpenWaggle/ts-match/commit/6ad6ecfd94ff64376349c2d2622dcd48c65e2c94))
* **check:** fail a gate step whose package.json script is missing ([7ef724c](https://github.com/OpenWaggle/ts-match/commit/7ef724ce35206918d6cfe6255e46f236c11b7a48))
* **check:** reject unknown step ids in --skip ([f5dd6dc](https://github.com/OpenWaggle/ts-match/commit/f5dd6dc75a086f16ef6d735f64d248779b3918b0))
* **check:** run the editor-DX tests alone in verify and rebuild when the CJS writer changes ([5a0ffb7](https://github.com/OpenWaggle/ts-match/commit/5a0ffb772e893d6d15e336cd1def231fbf34b463))
* **match-by:** keep the boolean .when overload for guards of handled members ([9f7c7dc](https://github.com/OpenWaggle/ts-match/commit/9f7c7dc0e8e5fe9feb9ddac6c338a58b0e750526))
* **match-by:** narrow split-tag members by intersection and address review ([8de1b78](https://github.com/OpenWaggle/ts-match/commit/8de1b789591f9cc6b7457ef0d6eecb5b09c25da8))
* **match-by:** narrow union discriminant members tag by tag ([3c3657b](https://github.com/OpenWaggle/ts-match/commit/3c3657bb5d8b56e932e7fd845c47d4d5fcdd77ca)), refs [#43](https://github.com/OpenWaggle/ts-match/issues/43)
* **match-by:** narrow union-tagged members tag by tag across branches ([1bac1f6](https://github.com/OpenWaggle/ts-match/commit/1bac1f69c1d5138f28c3fc652840f8d218f59091))
* **match-by:** tighten the wide .when guard overload and collapse narrowing display ([7edd658](https://github.com/OpenWaggle/ts-match/commit/7edd658bdfbeba1b50c8e047dcfc2065ffb9c639))
* **pr:** stop counting revert as a releasing title type ([19e0078](https://github.com/OpenWaggle/ts-match/commit/19e007881de5b801579f18f0b4ea3ad8337e5cb8))
* **skill:** lead the shipped skill description with its trigger and state the TypeScript 6.0.2 floor ([492bb8a](https://github.com/OpenWaggle/ts-match/commit/492bb8aa576d9c16dc6db9be35748f3943ca9cdf))
* **skill:** state the TypeScript 6.0.2 floor in the shipped skill ([6770a73](https://github.com/OpenWaggle/ts-match/commit/6770a735bfacc4b587221c71bc8f2bc6589f9973))

## [1.8.0](https://github.com/OpenWaggle/ts-match/compare/v1.7.1...v1.8.0) (2026-12-23)


### Features

* add progressive skill, CLI installer, ESLint subpath, and package docs ([9cc7843](https://github.com/OpenWaggle/ts-match/commit/9cc7843bc3695543a94ecefad71c81fdcd27510a))
* add progressive skill, CLI installer, ESLint subpath, and package docs ([60cca31](https://github.com/OpenWaggle/ts-match/commit/60cca3175cf339724974fafde190a846678679a1))


### Bug Fixes

* harden CLI safety, ESLint AST analysis, and subpath package docs ([7b155c6](https://github.com/OpenWaggle/ts-match/commit/7b155c646354c4a20275ed194605c2f52cefc635))
* resolve Round 2 ESLint control-flow, binding scope, and atomic CLI findings ([128cba1](https://github.com/OpenWaggle/ts-match/commit/128cba133988c64c1cfceda1cb55c6286a2f23ec))
* resolve Round 3 ESLint value-carrier, memoization, and CLI ancestor findings ([955e1d6](https://github.com/OpenWaggle/ts-match/commit/955e1d6812ed787e1cf5a6b7ceb23b9a2a24ce62))
* resolve Round 4 ESLint variable-carrier, var scoping, and CLI hint findings ([fe1db26](https://github.com/OpenWaggle/ts-match/commit/fe1db26cf3d5c7ae3f280205b34eecdf717be85e))

## [1.7.1](https://github.com/OpenWaggle/ts-match/compare/v1.7.0...v1.7.1) (2026-12-23)


### Bug Fixes

* migrate package to @openwaggle/ts-match and pin release browser runner ([c3651c3](https://github.com/OpenWaggle/ts-match/commit/c3651c3a104f5ace6a5e70b5e1a569581f8cac8c))
* migrate package to @openwaggle/ts-match and pin release browser runner ([a1ba87c](https://github.com/OpenWaggle/ts-match/commit/a1ba87cee6f9f0432515677cc4845a583ef8661b))

## [1.7.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.6.2...v1.7.0) (2026-12-23)


### Features

* optimize runtime hot paths, module-scope types, add compiled handlers and diagnostics ([5679772](https://github.com/DiegoGBrisa/ts-match/commit/5679772810219388f9e0bf94c48a583231d670b5))
* optimize runtime hot paths, module-scope types, add compiled handlers and diagnostics ([1b81840](https://github.com/DiegoGBrisa/ts-match/commit/1b818409ed18177b6a06d07bd5827ce01b2413ee))


### Bug Fixes

* address code review findings across types, runtime caches, diagnostics, and CI ([283976e](https://github.com/DiegoGBrisa/ts-match/commit/283976e9330af2cf15351bccddfefb070bad4114))
* merge multi-key named selections in nested mixed unions ([82b8065](https://github.com/DiegoGBrisa/ts-match/commit/82b8065adde8edbb21ee516ed1b06d05dbd9af1a))
* tighten tuple readonly metadata, sparse array cache guard, and group return inference ([dca11e5](https://github.com/DiegoGBrisa/ts-match/commit/dca11e59970904a3c9e6d3719115f72263429586))

## [1.6.2](https://github.com/DiegoGBrisa/ts-match/compare/v1.6.1...v1.6.2) (2026-07-10)


### Bug Fixes

* preserve matcher boundary invariants ([f5c354e](https://github.com/DiegoGBrisa/ts-match/commit/f5c354ec875a273947b1c400d24dcfaf32111373))

## [1.6.1](https://github.com/DiegoGBrisa/ts-match/compare/v1.6.0...v1.6.1) (2026-06-11)


### Bug Fixes

* share package runtime tokens ([4be303e](https://github.com/DiegoGBrisa/ts-match/commit/4be303ea0c4f697df88a551e000eb0d80ef4aad7))
* support commonjs script consumers ([cb3ab01](https://github.com/DiegoGBrisa/ts-match/commit/cb3ab0191a3ad178ba5d1bd091d68a730a0e7567))

## [1.6.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.5.0...v1.6.0) (2026-06-11)


### Features

* enhance file classification and testing checks in code quality scripts ([ec34f50](https://github.com/DiegoGBrisa/ts-match/commit/ec34f50b4b7fa337f538acac835054b1749902ca))


### Bug Fixes

* allow slower editor dx probes ([6f9f4f1](https://github.com/DiegoGBrisa/ts-match/commit/6f9f4f110e8b1e05918b5e0e03edba85d17b8a3d))
* keep editor dx tests out of coverage ([b30a6c2](https://github.com/DiegoGBrisa/ts-match/commit/b30a6c2eef61caff797727870b48933239ffd25a))
* preserve packaged type declarations ([3ebaff9](https://github.com/DiegoGBrisa/ts-match/commit/3ebaff9c1abbb9a7e0d8cada888a8a5f5682ef9e))

## [1.5.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.4.0...v1.5.0) (2026-06-09)


### Features

* add collection captures ([c60a9e2](https://github.com/DiegoGBrisa/ts-match/commit/c60a9e269948dd87aa9b49371374d1780a135ef3))
* add collection captures ([c468431](https://github.com/DiegoGBrisa/ts-match/commit/c4684312854163c5ba26030e4be23da0d415abb0))


### Bug Fixes

* reject collect in tuple patterns ([f2d4c45](https://github.com/DiegoGBrisa/ts-match/commit/f2d4c4556a78389177cdf478f30be11d4a82545c))
* validate collection capture conflicts ([25e2a55](https://github.com/DiegoGBrisa/ts-match/commit/25e2a55516dc9f90ebd887a564f5e580ae0d4f12))

## [1.4.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.3.0...v1.4.0) (2026-06-05)


### Features

* add collection pattern helpers ([df98f6d](https://github.com/DiegoGBrisa/ts-match/commit/df98f6d3fbadd20d66c8d5860596f0c654eb717e))
* add collection pattern helpers ([7713e42](https://github.com/DiegoGBrisa/ts-match/commit/7713e423bbbab92a5510a3a8768622c884057ba2))


### Bug Fixes

* support readonly collection narrowing ([2d2761c](https://github.com/DiegoGBrisa/ts-match/commit/2d2761c3e48196c934ac9f1d0605a6283cb6c224))

## [1.3.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.2.0...v1.3.0) (2026-06-04)


### Features

* **patterns:** add convenience helper patterns ([b85c040](https://github.com/DiegoGBrisa/ts-match/commit/b85c040efd52162050dbca834e7da0e2b9ebba94))

## [1.2.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.1.0...v1.2.0) (2026-05-04)


### Features

* **match:** add promise-aware builders ([737ab73](https://github.com/DiegoGBrisa/ts-match/commit/737ab73750af37057f2d8da0645564d7bb3f0a7b))


### Bug Fixes

* **match:** harden promise runtime validation ([c1643b6](https://github.com/DiegoGBrisa/ts-match/commit/c1643b687434293f4a719cff3cb000521f64eef1))
* **runtime:** validate tags and union patterns ([05d788b](https://github.com/DiegoGBrisa/ts-match/commit/05d788bf0006674820f432830625995db0121579))
* **types:** strengthen inference and matchBy grouped entries ([42990ec](https://github.com/DiegoGBrisa/ts-match/commit/42990ecc0c5f3e58f1ebd540dc734928e9a8bf91))

## [1.1.0](https://github.com/DiegoGBrisa/ts-match/compare/v1.0.3...v1.1.0) (2026-04-30)


### Features

* **dx:** improve autocomplete inference ([c0e4966](https://github.com/DiegoGBrisa/ts-match/commit/c0e4966c496dfcc6b351463d852c6bcca8a088f2))


### Bug Fixes

* **dx:** harden autocomplete inference ([cfc303a](https://github.com/DiegoGBrisa/ts-match/commit/cfc303a63abc6f0484e290de1c49cc0b73da9df5))
* **group:** harden group tag arrays ([98dcd69](https://github.com/DiegoGBrisa/ts-match/commit/98dcd69123cc8c2584d2865f698d8221c4780589))
* **group:** reject empty array groups ([bb945a7](https://github.com/DiegoGBrisa/ts-match/commit/bb945a788b6d229404a613826a0735c41dcda49f))
* **types:** require static grouped tags for coverage ([13d3271](https://github.com/DiegoGBrisa/ts-match/commit/13d32715737c4ab80f40c54996db7f3e6bf27cad))

## [1.0.3](https://github.com/DiegoGBrisa/ts-match/compare/v1.0.2...v1.0.3) (2026-04-30)


### Bug Fixes

* **release:** align package provenance metadata ([1614f89](https://github.com/DiegoGBrisa/ts-match/commit/1614f89e913ad947f1e5da2f092e6de4daefa28c))
* **release:** align package provenance metadata ([0d0a1e4](https://github.com/DiegoGBrisa/ts-match/commit/0d0a1e4b68a476b92b201c918cd55c3be69428ff))
* **release:** use trusted publishing runtime ([1dac070](https://github.com/DiegoGBrisa/ts-match/commit/1dac070f09b89f56c3e1fea9719b1dec6d7df3e9))
* **release:** use trusted publishing runtime ([96731e4](https://github.com/DiegoGBrisa/ts-match/commit/96731e4d5a2ed153cac7cd73014235757db62e09))

## [1.0.2](https://github.com/DiegoGBrisa/ts-match/compare/v1.0.1...v1.0.2) (2026-04-30)


### Bug Fixes

* **release:** allow manual publish recovery ([b480e7a](https://github.com/DiegoGBrisa/ts-match/commit/b480e7ab2d1b7bab2ab4d81e914547099ad7afa7))
* **release:** allow manual publish recovery ([d26add9](https://github.com/DiegoGBrisa/ts-match/commit/d26add9838c273ffffaee9b08c9fd874805e7578))
* **release:** avoid changelog formatting gate ([695a38b](https://github.com/DiegoGBrisa/ts-match/commit/695a38b71119fd6ade42d88e7994d8c460cbd1e2))
* **release:** avoid changelog formatting gate ([8c55c4e](https://github.com/DiegoGBrisa/ts-match/commit/8c55c4ece5a46bc0b1ee2d5f09435a31c660ad63))
* **release:** publish validated tarball ([8e4d25c](https://github.com/DiegoGBrisa/ts-match/commit/8e4d25ca75a5b1cb25fbd808989d6b23b3b8c0fd))
* **release:** publish validated tarball ([1a14ebd](https://github.com/DiegoGBrisa/ts-match/commit/1a14ebd0051cf5847cc84ee814ac9f858a6dcdd6))

## [1.0.1](https://github.com/DiegoGBrisa/ts-match/compare/v1.0.0...v1.0.1) (2026-04-29)

### Bug Fixes

- **ci:** address release review feedback ([646618e](https://github.com/DiegoGBrisa/ts-match/commit/646618e70f6db70597b6840cefe3620f4c8d627f))
- **ci:** validate initial push commit range ([2429775](https://github.com/DiegoGBrisa/ts-match/commit/24297753bcc158516861d222721d3a67390a9791))

## [1.0.0] - 2026-04-29

Initial stable release of **ts-match**.

### Features

- TypeScript-first pattern matching with structural `match(...)`, discriminant `matchBy(...)`, and promise-normalized matching APIs.
- Exhaustive checking for closed unions through `.exhaustive()` and explicit fallback handling through `.otherwise(...)`.
- Discriminant dispatch through `matchBy(...).with(...).exhaustive()`, object-map `.cases({...})`, partial case maps, and grouped case callbacks.
- Pattern helpers through `P` and named `p*` exports for primitives, arrays, tuples, records, objects, predicates, optional values, negation, exclusion, and selections.
- Runtime validation helpers with `isMatching(...)` and `assertMatching(...)`.
- Selection support for passing selected values directly to handlers, including optional selections that capture `undefined` when absent.
- Focused subpath imports for `match`, `match-by`, `patterns`, `assertions`, `errors`, and `group`.

### TypeScript and diagnostics

- Strong narrowed handler inference for common object, tuple, union, and discriminant-matching paths.
- Branded `ts-match:` type-level diagnostics for non-exhaustive matches, impossible patterns/tags, invalid paths, invalid rest/select/exclude usage, repeated selection containers, and invalid record/object-map cases.
- Diagnostic fixtures published in the package so users and coding agents can inspect expected TypeScript error shapes.

### Package and documentation

- ESM-only package for Node 20+.
- Zero runtime dependencies.
- Public examples covering basic matching, discriminated unions, async matching, direct and nested `matchBy`, grouped cases, pattern helpers, named helper imports, runtime validation, error handling, real-world events, performance-friendly hoisting, and partial case maps.
- Portable agent skill at `docs/agent-skill/SKILL.md` for coding agents using ts-match in downstream repositories.
- Native benchmark at `benchmarks/native.ts` for inspecting public runtime performance scenarios.
