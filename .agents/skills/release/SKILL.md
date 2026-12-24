---
name: release
description: Use when a change touches releases, versions, CHANGELOG.md, release-please, npm publishing, provenance, deprecation, or the commit types that pick a version.
---

# Release

`docs/release.md` is the release process. Read it before you change anything in this list: `.github/workflows/release-please.yml`, `release-please-config.json`, `.release-please-manifest.json`, `CHANGELOG.md`, the `release:*` scripts, `scripts/verify-*.ts`, `scripts/extract-release-notes.ts`, package `files`/`exports`, or the npm Trusted Publisher. ADR 0003 (npm publish stays on Node with provenance) and ADR 0005 (GitHub stays primary for CI, tags and releases) record why it works this way.

## How a version is chosen

release-please reads the Conventional Commits that landed on `main` since the last release:

- `fix(scope): …` releases a patch.
- `feat(scope): …` releases a minor.
- `feat(scope)!: …` or `fix(scope)!: …` releases a major. Use `!` in the subject for a breaking change; a `BREAKING CHANGE:` footer alone is easy to miss in review.
- `docs`, `test`, `chore`, `refactor`, `ci`, `build`, `perf` do not release by themselves. Use the type that matches what a consumer sees: a refactor that changes public types is a `fix` or `feat`.

The package ships `skills/ts-match/`, so a change only to the shipped skill is a consumer-visible change. Ship it as `fix(skill): …`.

## Do not

- Bump `version` in `package.json` or edit `.release-please-manifest.json` by hand. release-please owns both, and `CHANGELOG.md`.
- Merge the release PR as an agent. A person reviews the version and changelog and merges it.
- Publish with `bun publish`, `pnpm publish` or `yarn npm publish`. The workflow publishes the validated tarball with `npm publish --provenance`; `bun publish` cannot produce npm provenance (ADR 0003).
- Unpublish a version. npm versions are immutable; deprecate a bad one with `npm deprecate @openwaggle/ts-match@<version> "<why>"` and release a fix.
- Change a public API without updating `skills/ts-match/` (its `SKILL.md` and `references/`) in the same PR. Downstream agents learn the API from the shipped skill, and `bun run test:docs` compiles its code blocks against `dist/`.
- Set `NPM_TOKEN` or add another long-lived npm credential. Publishing uses npm Trusted Publishing from `release-please.yml` in the `npm` environment.
- Move releases, tags or CI to TanStack Source. They stay on GitHub Actions until an ADR replaces ADR 0005.

## Before a release-sensitive PR goes ready

Run `bun run release:preflight`. It runs `bun run check`, the type, bundle and runtime budgets, `bun run pack:check:only`, `bun audit --prod` and the zero-runtime-dependency check. The release workflow runs the same checks on Node 20, 22 and 24, plus native Temporal on Node 26, Chromium and Firefox.

## When a release fails

Follow "Failed release recovery" in `docs/release.md`. A GitHub Release with no npm version is recovered with a manual `workflow_dispatch` of the Release Please workflow and `publish_tag`; a version that npm already accepted is fixed forward with the next release.
