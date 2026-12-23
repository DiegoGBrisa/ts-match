import { assertMatching, isMatching, P } from '@openwaggle/ts-match'

declare const input: unknown

const config = {
  name: P.string,
  scores: P.record(P.string, P.number),
  flags: P.record(P.string, P.boolean),
  mode: P.union('fast', 'safe'),
  limits: P.optional({ cpu: P.number, memory: P.number }),
}

assertMatching(config, input)

export const name: string = input.name
export const firstScore: number | undefined = input.scores['first']
export const isConfig = isMatching(config)
export const assertScores: (value: unknown) => asserts value is Record<string, number> = (value) =>
  assertMatching(P.record(P.string, P.number), value)
