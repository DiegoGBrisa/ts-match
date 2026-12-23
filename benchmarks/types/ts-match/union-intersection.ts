import { match, P } from '@openwaggle/ts-match'
import type { ApiResponse, Event5 } from '../fixtures/unions.js'

const UNAUTHORIZED = 401
const FORBIDDEN = 403
const NOT_FOUND = 404

declare const event: Event5
declare const response: ApiResponse

export const eventKind: string = match(event)
  .with({ type: P.union('created', 'renamed') }, (value) => `new:${value.id}`)
  .with(P.intersection({ type: 'moved' }, { to: P.string }, { id: P.string }), (value) => value.to)
  .with(P.union({ type: 'archived', at: P.number }, { type: 'deleted', hard: true }), (value) => value.id)
  .with({ type: 'deleted' }, (value) => value.id)
  .exhaustive()

export const responseKind: string = match(response)
  .with(
    P.union({ status: 'loading' }, { status: 'error', error: { code: P.union(UNAUTHORIZED, FORBIDDEN, NOT_FOUND) } }),
    (value) => value.status,
  )
  .with(
    P.intersection({ status: 'ok' }, { data: { user: { roles: P.array(P.union('admin', 'member')) } } }),
    () => 'staff',
  )
  .otherwise(() => 'other')
