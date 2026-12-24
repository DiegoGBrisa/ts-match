import { match, P } from '@openwaggle/ts-match'
import type { ApiResponse } from '../fixtures/unions.js'

declare const response: ApiResponse

export const summary: string = match(response)
  .with(
    {
      status: 'ok',
      data: { user: { profile: { name: P.string, address: { city: 'Valencia', geo: { lat: P.number } } } } },
    },
    (value) => `${value.data.user.profile.name} near ${String(value.data.user.profile.address.geo?.lat)}`,
  )
  .with(
    { status: 'ok', data: { user: { profile: { address: { zip: P.string } }, roles: P.array('admin') } } },
    (value) => `admin ${value.data.user.profile.name}`,
  )
  .with({ status: 'ok' }, (value) => value.data.user.profile.address.city)
  .with({ status: 'error', error: { code: P.number, detail: { message: '' } } }, () => 'unknown')
  .with({ status: 'error', error: { detail: { message: P.string } } }, (value) => value.error.detail.message)
  .with({ status: 'loading', progress: P.number }, (value) => `${String(value.progress)}%`)
  .exhaustive()
