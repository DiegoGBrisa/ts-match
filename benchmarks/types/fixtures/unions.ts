type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

/** Tags `e00` to `e99`. */
export type Tag100 = `e${Digit}${Digit}`

/** Tags `e00` to `e24`. */
export type Tag25 = `e0${Digit}` | `e1${Digit}` | `e2${0 | 1 | 2 | 3 | 4}`

type TaggedEvent<TTag extends string> = { [K in TTag]: { readonly type: K; readonly value: number } }[TTag]

export type Event5 =
  | { readonly type: 'created'; readonly id: string }
  | { readonly type: 'renamed'; readonly id: string; readonly name: string }
  | { readonly type: 'moved'; readonly id: string; readonly to: string }
  | { readonly type: 'archived'; readonly id: string; readonly at: number }
  | { readonly type: 'deleted'; readonly id: string; readonly hard: boolean }

export type Event25 = TaggedEvent<Tag25>

export type Event100 = TaggedEvent<Tag100>

export type PhasedEvent =
  | { readonly id: string; readonly meta: { readonly phase: 'queued'; readonly position: number } }
  | { readonly id: string; readonly meta: { readonly phase: 'running'; readonly startedAt: number } }
  | { readonly id: string; readonly meta: { readonly phase: 'paused'; readonly reason: string } }
  | { readonly id: string; readonly meta: { readonly phase: 'failed'; readonly error: string } }
  | { readonly id: string; readonly meta: { readonly phase: 'done'; readonly result: number } }
  | { readonly id: string; readonly meta: { readonly phase: 'cancelled'; readonly by: string } }

export type ApiResponse =
  | {
      readonly status: 'ok'
      readonly data: {
        readonly user: {
          readonly profile: {
            readonly name: string
            readonly address: { readonly city: string; readonly zip: string; readonly geo?: { readonly lat: number } }
          }
          readonly roles: readonly ('admin' | 'member' | 'guest')[]
        }
      }
    }
  | {
      readonly status: 'error'
      readonly error: { readonly code: number; readonly detail: { readonly message: string } }
    }
  | { readonly status: 'loading'; readonly progress: number }
