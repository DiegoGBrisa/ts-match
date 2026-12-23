import { describe, expect, it } from 'vitest'
import { matchBy } from '../../index.js'

// Runtime counterpart of src/match-by/__typecheck__/split-tags.typecheck.ts (issue #43):
// a member whose tag is a union is dispatched tag by tag across separate branches.
type State = { readonly status: 'ready' } | { readonly status: 'live' | 'loading'; readonly message?: string }

const states: readonly State[] = [{ status: 'ready' }, { status: 'loading' }, { status: 'live', message: 'on air' }]

describe('matchBy split-tag members', () => {
  it('dispatches each tag of a union-tagged member to its own .with branch', () => {
    const separate = (state: State) =>
      matchBy(state, 'status')
        .with('ready', () => 'ready')
        .with('loading', (value) => `loading:${value.status}`)
        .with('live', (value) => `live:${value.message ?? ''}`)
        .exhaustive()

    expect(states.map(separate)).toEqual(['ready', 'loading:loading', 'live:on air'])
  })

  it('compiles the same chain with matchBy.handler', () => {
    const compiled = matchBy
      .handler<State>()('status')
      .with('ready', () => 0)
      .with('loading', () => 1)
      .with('live', () => 2)
      .exhaustive()

    expect(states.map(compiled)).toEqual([0, 1, 2])
  })

  it('resolves the same chain with matchBy.promise', async () => {
    const results = await Promise.all(
      states.map((state) =>
        matchBy
          .promise(Promise.resolve(state), 'status')
          .with('ready', () => 0)
          .with('loading', () => 1)
          .with('live', () => 2)
          .exhaustive(),
      ),
    )

    expect(results).toEqual([0, 1, 2])
  })

  it('passes the tags left on a split member to .otherwise and type-guard .when', () => {
    const isBusy = (value: State): value is Extract<State, { readonly status: 'live' | 'loading' }> =>
      value.status !== 'ready'

    const viaOtherwise = (state: State) =>
      matchBy(state, 'status')
        .with('loading', () => 'loading')
        .otherwise((value) => value.status)

    const viaGuard = (state: State) =>
      matchBy(state, 'status')
        .with('loading', () => 'loading')
        .when(isBusy, (value) => `busy:${value.status}`)
        .with('ready', () => 'ready')
        .exhaustive()

    expect(states.map(viaOtherwise)).toEqual(['ready', 'loading', 'live'])
    expect(states.map(viaGuard)).toEqual(['ready', 'loading', 'busy:live'])
  })

  it('covers numeric tags through numeric object-map keys in .partial', () => {
    type Response = { readonly code: 200 | 201 } | { readonly code: 404 }
    const responses: readonly Response[] = [{ code: 200 }, { code: 201 }, { code: 404 }]

    const describeResponse = (response: Response) =>
      matchBy(response, 'code')
        .partial({ 200: () => 'ok' })
        .partial({ 201: () => 'created', 404: () => 'missing' })
        .exhaustive()

    expect(responses.map(describeResponse)).toEqual(['ok', 'created', 'missing'])
  })
})
