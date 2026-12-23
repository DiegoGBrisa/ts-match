---
name: write-a-skill
description: Use when creating, writing, updating, migrating or packaging an agent skill, in .agents/skills or the shipped skills/ts-match: metadata, layout, token cost.
license: Complete terms in LICENSE.txt
---

# Write a skill

Create skills as reusable agent expertise, not as long-form documentation dumps.

## Skill shape

Every skill has a required `SKILL.md` file and optional resources:

```text
skill-name/
  SKILL.md
  scripts/      # deterministic helpers
  references/   # detailed docs loaded only when needed
  assets/       # files used as output/input assets
```

## Process

1. Understand concrete usage examples.
2. Identify what should be in `SKILL.md` versus `scripts/`, `references/`, or `assets/`.
3. For new skills, run the bundled initializer:

```bash
scripts/init_skill.py <skill-name> --path <output-directory>
```

4. Keep `SKILL.md` lean. Move detailed reference material into `references/`.
5. Write metadata carefully. The `name` and `description` decide when agents load the skill (see "Descriptions are context pointers" below).
6. Use imperative, objective instructions. Avoid chatty second-person prose.
7. Validate/package with the bundled scripts when useful:

```bash
scripts/quick_validate.py <path/to/skill-folder>
scripts/package_skill.py <path/to/skill-folder>
```

## Metadata requirements

- `name` is required and matches the folder id.
- `description` is required, at most 160 characters, and starts with the trigger ("Use when …"). `bun run test:docs` checks both for every `.agents/skills/*/SKILL.md` and for the shipped `skills/ts-match/SKILL.md`.
- Descriptions are specific enough for an agent to choose between adjacent skills.

## Descriptions are context pointers

A skill's description is a pointer to material the agent has not read yet, and so is every line of always-loaded text: `AGENTS.md`, the skills listing, tool descriptions and tool rules, plus the `MEMORY.md` index that `AGENTS.md` sends agents to before non-trivial work. The agent sees only the pointer. Its wording decides whether the agent ever opens what it points to, so write it for the moment the agent should follow it, not as a summary of the contents.

- Give each distinct case its own trigger. A skill that applies when touching `src/types/` and also when a type benchmark goes red names both. One abstract phrase such as "type work" matches neither request well.
- Front-load the trigger. Start with "Use when" and the word a request will contain ("type benchmark", "release", "skill"), not with "This skill should be used when". Agents scan the first words of each pointer.
- Stay within 160 characters. Pi's skills listing, which OpenWaggle and other agents show, cuts each description at 160 characters, so anything after that is never read when the agent decides what to load.
- Name concrete things a request mentions: paths, commands, file names, error text such as `ts-match: match is not exhaustive`.
- Say when not to load a skill only when an adjacent skill would be confused with it.

The shipped skill `skills/ts-match/SKILL.md` follows the same rules, and its description is read by agents in every project that installs `@openwaggle/ts-match`. Its body, its `references/` and every `ts` code block in them are checked by `bun run test:docs`: each block compiles against `dist/`, and every topic in the CLI's `REFERENCE_FILES` (`src/cli/index.ts`) exists.

## Always-loaded text costs tokens every turn

Skill metadata, tool declarations and `AGENTS.md` are in the prompt of every model call in every Session, and most Sessions read `MEMORY.md` too. Each added line is paid again on every turn. `SKILL.md` bodies, references and memory topic files cost tokens only when an agent opens them. Put a fact behind a pointer unless the agent needs it to decide what to read.

Measure before and after an edit with the o200k tokenizer that the memory caps also use:

```bash
bun run tokens:count AGENTS.md MEMORY.md .agents/skills/<skill>/SKILL.md
```

Report the token delta of every change to always-loaded text. A new pointer has to save more reading than it costs on every turn.

## Vendored skills

`skills-lock.json` pins each skill copied from another repository to its upstream repository, path, commit and content hash. After editing a vendored skill, record the edit and the reason with `bun scripts/skills-lock.ts record <skill> --reason "<why>"`. A skill written in this repository goes under `firstParty` in the same file. `bun run skills-lock:drift` fetches each upstream and reports what changed since the pinned commit.

## Progressive disclosure

- Metadata is always visible.
- `SKILL.md` is loaded when the skill triggers.
- Scripts and references are loaded only when needed.

Do not duplicate the same rule in multiple files. Prefer one canonical location and link to it.
