# Match Module

Owns the structural `match(value)` Matcher and `match.promise(value)` Promise builder seam.

Start here:

- `index.ts` exposes the public `match` function (`match`, `match.promise`, `match.handler`) and subpath types.
- `runtime.ts` owns branch normalization and sync/promise/compiled Matcher evaluation.
- `sync-builder.ts` models synchronous Matcher chaining.
- `promise-builder.ts` models Promise builder chaining and safe terminals.
- `handler-builder.ts` models reusable compiled `match.handler<T>()` builders.
- `__tests__/` and `__typecheck__/` contain runtime and type tests for this module.

Do not put `matchBy` Case dispatch here; use `src/match-by/`.
