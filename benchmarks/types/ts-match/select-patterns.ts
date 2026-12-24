import { match, P } from '@openwaggle/ts-match'
import type { ApiResponse, Event5 } from '../fixtures/unions.js'

declare const event: Event5
declare const response: ApiResponse

export const selected: string = match(event)
  .with({ type: 'renamed', id: P.select('id'), name: P.select('name') }, ({ id, name }) => `${id}:${name}`)
  .with({ type: 'moved', id: P.select('id'), to: P.select('to', P.string) }, ({ id, to }) => `${id}->${to}`)
  .with({ type: 'archived', at: P.select() }, (at) => String(at))
  .otherwise((value) => value.id)

export const nested: string = match(response)
  .with(
    {
      status: 'ok',
      data: {
        user: {
          profile: { name: P.select('name'), address: { city: P.select('city'), zip: P.select('zip') } },
          roles: P.select('roles'),
        },
      },
    },
    ({ name, city, zip, roles }) => `${name} ${city} ${zip} ${roles.join(',')}`,
  )
  .with(
    { status: 'error', error: { code: P.select('code'), detail: { message: P.select('message') } } },
    (value) => `${String(value.code)} ${value.message}`,
  )
  .with({ status: 'loading', progress: P.select() }, (progress) => String(progress))
  .exhaustive()
