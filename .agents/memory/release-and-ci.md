# Release and CI

Where CI and releases run, and how GitHub and TanStack Source divide the work. Load it before touching `.github/workflows/`, release scripts, the PR scripts, or when a forge command does not do what you expect.

## GitHub is primary; Source mirrors it

ts-match lives on GitHub (`OpenWaggle/ts-match`) and syncs to TanStack Source with the same issue and PR numbers. CI, release-please, tags, GitHub Releases and npm provenance all run on GitHub Actions, because npm Trusted Publishing needs the GitHub OIDC identity and Source has no equivalent yet (ADR 0005). Links to PRs and issues point at Source (`https://source.tanstack.com/@OpenWaggle/ts-match/pull/<n>`); links to releases and Actions runs stay on GitHub.

## The forge split

`src` handles work items: issues, opening draft PRs, viewing PRs, editing bodies, commenting and marking ready. `gh` handles what GitHub Actions and reviewers produce: checks, job logs, reruns, review threads, reactions and releases. `scripts/pr/source.ts` wraps `src`, `scripts/pr/github.ts` wraps `gh`. The command-level facts from the spike (`-R`, pushing to the Source remote) are in the `tooling` topic.

## Releases are published from GitHub only

release-please opens the release PR; a person merges it; the same workflow validates the tag on Node 20, 22 and 24 (plus native Temporal lanes) and publishes the packed tarball with `npm publish --provenance`. `bun publish` cannot produce provenance (ADR 0003). `docs/release.md` has the steps and the recovery paths.
