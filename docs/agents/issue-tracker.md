# Issue tracker: GitHub Issues through `src`

Issues and PRDs for this repository are GitHub issues on `OpenWaggle/ts-match`. Create and change them with the TanStack Source CLI, `src`, which writes them to GitHub with the same number (ADR 0005). This clone's only remote is GitHub, so pass `-R OpenWaggle/ts-match` to every `src` command.

## Conventions

- **Create an issue**: `src issue create -R OpenWaggle/ts-match --title "..." --body-file <file>`. Write multi-line bodies to a file in `$TMPDIR` first.
- **Read an issue**: `src issue view -R OpenWaggle/ts-match <number> --comments`.
- **List issues**: `src issue list -R OpenWaggle/ts-match --state open --label <label>`.
- **Comment on an issue**: `src issue comment -R OpenWaggle/ts-match <number> --body "..."`.
- **Apply or remove labels**: `src issue edit -R OpenWaggle/ts-match <number> --add-label "..."` or `--remove-label "..."`. A label missing on GitHub is created there.
- **Close**: `src issue comment` with the reason, then `src issue close -R OpenWaggle/ts-match <number>`. `src issue close` has no `--reason` flag.

Link an issue as `https://source.tanstack.com/@OpenWaggle/ts-match/issues/<number>`.

## When a skill says "publish to the issue tracker"

Create an issue with `src issue create`.

## When a skill says "fetch the relevant ticket"

Run `src issue view -R OpenWaggle/ts-match <number> --comments`.
