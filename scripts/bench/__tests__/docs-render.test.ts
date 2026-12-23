import { describe, expect, it } from 'vitest'
import { renderBundleSection, renderTypesSection, replaceBetweenMarkers } from '../docs-render.js'

describe('replaceBetweenMarkers', () => {
  const text = 'intro\n<!-- benchmarks:types:start -->\nold\n<!-- benchmarks:types:end -->\noutro\n'

  it('replaces only the marked region', () => {
    expect(replaceBetweenMarkers(text, 'types', 'new')).toBe(
      'intro\n<!-- benchmarks:types:start -->\n\nnew\n\n<!-- benchmarks:types:end -->\noutro\n',
    )
  })

  it('rejects missing, reversed or duplicated markers', () => {
    expect(() => replaceBetweenMarkers('no markers', 'types', 'x')).toThrow(/expected exactly one/)
    expect(() =>
      replaceBetweenMarkers('<!-- benchmarks:types:end --><!-- benchmarks:types:start -->', 'types', 'x'),
    ).toThrow()
    expect(() => replaceBetweenMarkers(`${text}${text}`, 'types', 'x')).toThrow()
  })
})

describe('renderTypesSection', () => {
  it('puts TypeScript 7 first and marks missing equivalents and errors', () => {
    const section = renderTypesSection({
      compilers: { '6': '6.0.3', '7': '7.1.2' },
      scenarios: [
        {
          name: 'a',
          title: 'A',
          'ts-match': {
            '6': { instantiations: 1200, types: 1, error: 'TS2589' },
            '7': { instantiations: 1000, types: 1 },
          },
        },
      ],
    })
    expect(section).toContain('| Scenario | ts-match TS 7 | ts-pattern TS 7 | ts-match TS 6 | ts-pattern TS 6 |')
    expect(section).toContain('| A | 1,000 | — | 1,200 (TS2589) | — |')
  })
})

describe('renderBundleSection', () => {
  it('shows README rows in kB with the ts-pattern gzip column', () => {
    const row = { minified: 30700, gzip: 7900, brotli: 7300 }
    const section = renderBundleSection({
      bundler: 'Bun 1.5.0',
      bundles: [
        { name: 'ts-match { match }', library: 'ts-match', entry: '{ match }', ...row },
        { name: 'ts-pattern { match }', library: 'ts-pattern', entry: '{ match }', ...row, gzip: 1800 },
      ],
    })
    expect(section).toContain('| `{ match }` | 30.7 kB | 7.9 kB | 7.3 kB | 1.8 kB |')
    expect(section).not.toContain('{ matchBy }')
  })
})
