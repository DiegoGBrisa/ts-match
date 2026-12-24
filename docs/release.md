# Release process

This document describes how ts-match releases work after the repository and npm package are already configured.

## Overview

Releases are driven by Conventional Commits and release-please:

1. Changes land on `main`.
2. release-please opens or updates a release PR.
3. The release PR updates `package.json`, `.release-please-manifest.json`, and `CHANGELOG.md`.
4. A person reviews and merges the release PR; agents never merge it. Merging creates a GitHub Release and tag.
5. The same Release Please workflow validates that tag and publishes `@openwaggle/ts-match` to npm with provenance.

The npm registry is the only publish target. npm, pnpm, Yarn, and Bun users all install the same npm package.

All of this runs on GitHub. The repository syncs to TanStack Source with the same issue and PR numbers, but CI, release-please, tags, GitHub Releases and npm provenance stay on GitHub Actions, because npm Trusted Publishing needs GitHub's OIDC identity ([ADR 0005](adr/0005-forge-split-and-agent-pr-lifecycle.md)). Contributors run the repository's scripts with Bun; publishing stays on `npm publish --provenance`, because `bun publish` does not produce npm provenance ([ADR 0003](adr/0003-bun-toolchain-node-consumers.md)).

## Commit messages

Use Conventional Commits for every commit that lands on `main`.

Release-triggering commits:

- `feat(scope): description` creates a minor release.
- `fix(scope): description` creates a patch release.
- `feat(scope)!: description` or a `BREAKING CHANGE:` footer creates a major release. Prefer `!` in the subject so the break shows in review.
- `fix(skill): description` ships a change to the shipped agent skill `skills/ts-match/` as a patch release. The skill is part of the package.

Non-release commits by themselves:

- `docs(scope): description`
- `test(scope): description`
- `chore(scope): description`
- `refactor(scope): description`
- `ci(scope): description`
- `build(scope): description`

If a docs or refactor change also changes public behavior, use the commit type that matches the public impact.

## Release PRs

release-please owns version and changelog updates. Do not bump `package.json` manually for normal releases.

The manifest records `1.0.0` as the current package version, and `release-please-config.json` uses `bootstrap-sha` to start release-note collection after that baseline. Future release PRs should only include commits made after the published `1.0.0` release baseline.

When a release PR opens:

1. Review the version bump.
2. Review the `CHANGELOG.md` entry.
3. Confirm CI is green.
4. Merge the release PR.

After merge, release-please creates the GitHub Release and the Release Please workflow publishes npm from the same workflow run. This avoids relying on a separate `release.published` workflow event, because GitHub does not start downstream workflow runs for releases created with the repository `GITHUB_TOKEN`.

## Automated npm publishing

`.github/workflows/release-please.yml` owns both release creation and npm publishing.

When release-please creates a stable release, the workflow:

1. Checks out the release tag.
2. Verifies the tag matches `package.json` version, for example `v1.2.3` ↔ `1.2.3`.
3. Runs validation on Node 20, 22, and 24.
4. Runs native Temporal integration tests on Node 26, where `globalThis.Temporal` is enabled by default.
5. Runs native Temporal integration tests in Chromium and Firefox through Playwright.
6. Runs package-manager smoke tests for npm, pnpm, Yarn v4, and Bun across Node 20, 22, and 24.
7. Verifies the publish job is running on Node 24 with npm 11.5.1 or newer, as required by npm Trusted Publishing.
8. Verifies package metadata is compatible with npm provenance, including `package.json` `repository.url`.
9. Verifies the npm version is not already published.
10. Builds and validates the publish tarball with `bun run pack:check`.
11. Re-checks provenance metadata inside the packed tarball.
12. Publishes that validated tarball with npm Trusted Publishing provenance:

```bash
npm publish .pack/<tarball>.tgz --ignore-scripts --provenance --access public
```

The npm Trusted Publisher must match the publishing workflow and environment:

- workflow filename: `release-please.yml`
- environment name: `npm`

The publish job uses Node 24 so the bundled npm CLI satisfies Trusted Publishing's npm 11.5.1+ and Node 22.14+ runtime requirements. The package metadata must include `repository.url: "https://github.com/OpenWaggle/ts-match"`, matching the repository identity in npm's provenance bundle. Manual recovery runs may normalize that metadata for legacy tags before packing, then the workflow validates the actual tarball metadata before `npm publish`.

The publish command uses `--ignore-scripts` because the workflow already runs the release validation gate and publishes a freshly built, validated tarball. This prevents tag-owned lifecycle scripts from re-running stale checks during historical recovery while keeping npm publication gated by CI.

Do not publish manually for normal releases.

## Changelog formatting

release-please owns `CHANGELOG.md` and may generate Markdown that differs from Prettier's preferred bullet and spacing style. `CHANGELOG.md` is intentionally excluded from Prettier so generated release PRs and historical release tags are not blocked by formatting-only churn.

## Local preflight

Before running release preflight for any public API, example, diagnostic, limitation, or recommended-usage change, update both user-facing docs and agent-facing docs. `README.md` is the user-facing source of truth, and `skills/ts-match/SKILL.md` (with `skills/ts-match/references/`) is the portable usage guide for downstream coding agents. Public helper/API releases are not release-ready until both are aligned with the new surface.

Run this before merging release-sensitive changes or before manually checking a release branch:

```bash
bun run release:preflight
```

That runs:

- linting and formatting checks;
- source and type tests;
- diagnostic fixture checks;
- runtime coverage;
- example validation;
- type instantiation budgets (`bench:types:check`);
- bundle size budgets (`bench:bundle:check`);
- runtime ratio budgets (`bench:runtime:check`);
- tarball contents and export smoke;
- production dependency audit;
- zero-runtime-dependency check.

Temporal runtime coverage is dynamic. On runtimes without `globalThis.Temporal`, `bun run test:temporal-real` asserts Temporal helpers match nothing and do not throw. The Node 26 CI lane sets `TS_MATCH_EXPECT_REAL_TEMPORAL=1` so release validation proves the helpers against real native Temporal objects.

Browser Temporal coverage is separate from the local preflight because it needs Playwright browsers:

```bash
TS_MATCH_BROWSER=chromium TS_MATCH_EXPECT_BROWSER_TEMPORAL=1 bun run test:temporal-browser
TS_MATCH_BROWSER=firefox TS_MATCH_EXPECT_BROWSER_TEMPORAL=1 bun run test:temporal-browser
```

CI installs the Playwright Chromium and Firefox browsers for these release gates. Safari/WebKit is not a required native Temporal lane while MDN marks Temporal as limited availability.

For package-manager-specific local checks, pack first:

```bash
bun run pack:check
```

Then run any installed package-manager smoke checks:

```bash
bun run smoke:package-manager -- npm
bun run smoke:package-manager -- pnpm
YARN_VERSION=4.5.3 bun run smoke:package-manager -- yarn
bun run smoke:package-manager -- bun
```

CI remains the source of truth for the full Node/package-manager matrix and the required native Temporal lanes.

## Performance budgets

Performance budgets are part of the release contract ([ADR 0004](adr/0004-performance-budgets-are-product-contract.md)), and every one fails CI:

- Type budgets in `benchmarks/type-budgets.json`: instantiation counts per consumer scenario, compiled against `dist/`, one set per TypeScript major. Checked by `bun run bench:types:check`.
- Bundle budgets in `benchmarks/bundle-budgets.json`: minified, gzip and brotli sizes per export, subpath and combination. Checked by `bun run bench:bundle:check`.
- Runtime budgets in `benchmarks/runtime-budgets.json`: each scenario's ratio to the handwritten native baseline measured in the same process, gated on Node 24. ts-match may not be slower than ts-pattern beyond a 5% noise margin, except the scenarios in `benchmarks/runtime-exceptions.json`, a list that only shrinks. Checked by `bun run bench:runtime:check`.

Raise a budget only in a reviewed change that says why; `bun run check:no-cheating` reports every raised budget.

## Package contents

`bun run pack:check` builds the package, creates a tarball, checks its contents against a strict allowlist, and runs public-subpath smoke tests for ESM import, CommonJS require, and TypeScript script consumers in a package without a `type` field.

The package intentionally includes:

- `dist` ESM JavaScript and declaration files;
- `dist-cjs` CommonJS compatibility JavaScript files;
- `README.md`;
- `CHANGELOG.md`;
- `LICENSE`;
- `docs`;
- `examples`;
- `diagnostics`;
- `benchmarks/native.ts` and its native benchmark helper modules.

The package intentionally excludes source maps, declaration maps, tests, type tests, and internal comparison/dispatch benchmarks.

## Verifying a published release

After the Release Please workflow publishes npm:

```bash
npm view @openwaggle/ts-match@<version> version
npm view @openwaggle/ts-match@<version> dist.integrity
```

Then verify package-manager installs if you want an extra manual check:

```bash
npm install @openwaggle/ts-match
pnpm add @openwaggle/ts-match
yarn add @openwaggle/ts-match
bun add @openwaggle/ts-match
```

Use disposable directories for manual install checks.

## Failed release recovery

### Validation fails before npm publish

If validation fails before `npm publish` runs, rerun the workflow only if the failure is clearly transient. Release validation runs the same checks as CI. The format step cannot fail on the changelog release-please writes, because `.prettierignore` excludes `CHANGELOG.md`. If the tag is bad, delete the GitHub Release and its tag with `gh release delete <tag> --cleanup-tag -R OpenWaggle/ts-match` (the pre-push hook refuses `git push --delete` for anything outside `ow/*`), fix `main`, and let release-please create a new release.

### GitHub Release exists but npm publish did not run

Use the Release Please workflow's manual dispatch with `publish_tag` set to the existing tag, for example `v1.0.1`. The workflow validates the tag, verifies the npm version is unpublished, and publishes with provenance. It installs with Bun from the tag's `.bun-version` and `bun.lock`, so it can only recover tags cut after the move to Bun (ADR 0003); an older tag needs a manual publish by the maintainer.

### npm version already exists

npm versions are immutable. If a version already exists, do not try to overwrite it. Confirm whether the package published successfully. If a fix is needed, make a new Conventional Commit and release the next version.

### npm publish succeeds but a later step fails

Treat the npm version as published. Fix forward with a new release.

## Do not do this

- Avoid running `npm publish` locally for normal releases.
- Use neither `pnpm publish`, `yarn npm publish`, nor `bun publish` for this package. `bun publish` cannot produce npm provenance.
- Never unpublish a version. Deprecate it with `npm deprecate` and release a fix.
- Keep `NPM_TOKEN` unset unless Trusted Publishing is intentionally replaced.
- Never reuse a published npm version.
- Leave release-please version bumps untouched, except intentional changelog wording edits inside the release PR.
- Do not merge the release PR as an agent. A person merges it.
- Do not move releases, tags or CI to TanStack Source while ADR 0005 stands.
