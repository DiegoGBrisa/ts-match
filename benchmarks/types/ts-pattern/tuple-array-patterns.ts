import { match, P } from 'ts-pattern'

type Command =
  | readonly ['move', number, number]
  | readonly ['say', string]
  | readonly ['batch', ...(readonly number[])]
  | readonly ['tags', readonly string[]]

declare const command: Command

export const label: string = match(command)
  .with(['move', P.number, P.number], ([, x, y]) => `${String(x)},${String(y)}`)
  .with(['say', P.string], ([, text]) => text)
  .with(['batch', ...P.array(P.number)], (value) => String(value.length))
  .with(['tags', P.array(P.string)], ([, tags]) => tags.join(','))
  .exhaustive()

declare const rows: readonly (readonly [string, number])[]

export const firstRow: string = match(rows)
  .with(P.array([P.string, P.number]), (value) => value.map(([name]) => name).join(','))
  .otherwise(() => '')
