# `src/eslint/`

Pure-AST ESLint v9+ flat-config plugin exported via `@openwaggle/ts-match/eslint`.

- Seam: `src/eslint/index.ts` (exports `tsMatchEslintPlugin`, `rules`, `configs`, and default export)
- Self-contained structural types: `src/eslint/types.ts` (avoids external `eslint` type imports in published `.d.ts`)
- AST & import/scope helpers: `src/eslint/ast.ts`, `src/eslint/imports.ts`
- Rules: `src/eslint/rules/` (`require-terminal`, `no-inline-cases-in-loop`, `prefer-match-by`, `no-switch`)
- Verification: `src/eslint/__tests__/` and `src/eslint/__typecheck__/`
