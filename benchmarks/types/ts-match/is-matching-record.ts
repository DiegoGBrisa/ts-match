import { isMatching, P } from '@openwaggle/ts-match'

declare const input: unknown

const scores = P.record(P.string, P.number)
const settings = { theme: P.union('light', 'dark'), retries: P.number, labels: P.record(P.string, P.string) }

export const isScores = isMatching(scores)
export const isSettings = isMatching(settings)

export function total(value: unknown): number {
  if (isMatching(scores, value)) return Object.values(value).reduce((sum, score) => sum + score, 0)
  if (isSettings(input)) return input.retries
  return 0
}
