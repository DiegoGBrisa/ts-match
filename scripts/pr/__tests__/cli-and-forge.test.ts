import { describe, expect, it } from 'vitest'
import { flagValue, hasFlag, normalizeArgs, positionalArgument, withoutFlag } from '../cli.js'
import { decode } from '../decode.js'
import { FORGE_ACTIONS, forgeCommand, forgeExecutable, REPOSITORY, repositoryPath, SOURCE_REMOTE } from '../forge.js'

describe('PR script arguments', () => {
  it('drops the -- that bun run forwards', () => {
    expect(normalizeArgs(['--', '--dry-run'])).toEqual(['--dry-run'])
    expect(normalizeArgs(['--dry-run'])).toEqual(['--dry-run'])
  })

  it('reads a flag value in both spellings and refuses a missing one', () => {
    expect(flagValue(['--since', 'abc'], '--since')).toBe('abc')
    expect(flagValue(['--since=abc'], '--since')).toBe('abc')
    expect(flagValue([], '--since')).toBeUndefined()
    expect(() => flagValue(['--since', '--watch'], '--since')).toThrow(/needs a value/)
    expect(hasFlag(['-h'], '--help', '-h')).toBe(true)
  })

  it('removes a flag with its value', () => {
    expect(withoutFlag(['--title', 'x', '--label', 'a', '--title=y'], '--title')).toEqual(['--label', 'a'])
  })

  it('finds the PR selector among flags and their values', () => {
    const valueFlags = new Set(['--reviewed-sha'])
    expect(positionalArgument(['--reviewed-sha', 'abc', '47'], valueFlags)).toBe('47')
    expect(positionalArgument(['47', '--dry-run'], valueFlags)).toBe('47')
    expect(positionalArgument(['--reviewed-sha', 'abc'], valueFlags)).toBeUndefined()
  })
})

describe('forge configuration (ADR 0005)', () => {
  it('sends the PR lifecycle through src and names the repository on every call', () => {
    expect(Object.values(FORGE_ACTIONS).every((cli) => cli === 'src')).toBe(true)
    expect(forgeCommand('markReady', ['pr', 'ready', '47']).args).toEqual([
      'pr',
      'ready',
      '47',
      '--repo',
      'OpenWaggle/ts-match',
    ])
  })

  it('uses the installed src when it is not on PATH, and gh as is', () => {
    expect(forgeExecutable('src', () => true)).toMatch(/\.source\/bin\/src$/)
    expect(forgeExecutable('src', () => false)).toBe('src')
    expect(forgeExecutable('gh', () => true)).toBe('gh')
  })

  it('builds REST paths and the Source remote from the one repository name', () => {
    expect(REPOSITORY).toBe('OpenWaggle/ts-match')
    expect(repositoryPath('issues/1/comments')).toBe('repos/OpenWaggle/ts-match/issues/1/comments')
    expect(SOURCE_REMOTE).toEqual({ name: 'source', url: 'https://source.tanstack.com/@OpenWaggle/ts-match.git' })
  })
})

describe('decode', () => {
  const isNumber = (value: unknown): value is number => typeof value === 'number'

  it('returns a value the guard accepts and names the shape it rejects', () => {
    expect(decode(isNumber, 1, 'count')).toBe(1)
    expect(() => decode(isNumber, 'x', 'count')).toThrow('Unexpected count shape: "x"')
    expect(() => decode(isNumber, undefined, 'count')).toThrow('Unexpected count shape: undefined')
  })
})
