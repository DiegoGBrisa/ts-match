type SelectionMode = 'none' | 'anonymous' | 'named'

/**
 * Mutable capture state used while a single pattern attempt is evaluated.
 *
 * The runtime supports either one anonymous capture or one object of named
 * captures per successful pattern. This state records the active capture mode and
 * payload while nested pattern helpers are traversed.
 *
 * @see https://github.com/DiegoGBrisa/ts-match/blob/main/docs/design.md#selection-semantics
 */
export interface SelectionState {
  mode: SelectionMode
  anonymous: unknown
  named: Record<PropertyKey, unknown> | undefined
  collected: Record<PropertyKey, unknown[]> | undefined
}

/**
 * Lightweight rollback point for speculative matching inside `P.intersection(...)`.
 *
 * Records existing capture keys and collected array lengths in O(# capture keys)
 * rather than copying collected arrays, keeping `P.array(P.intersection(..., P.collect(...)))`
 * linear in array length.
 */
export interface SelectionCheckpoint {
  readonly mode: SelectionMode
  readonly anonymous: unknown
  readonly named: Record<PropertyKey, unknown> | undefined
  readonly namedKeys: readonly PropertyKey[] | undefined
  readonly collected: Record<PropertyKey, unknown[]> | undefined
  readonly collectedLengths: readonly (readonly [PropertyKey, number])[] | undefined
}

export function checkpointSelection(selection: SelectionState): SelectionCheckpoint {
  const namedKeys = selection.named ? Reflect.ownKeys(selection.named) : undefined
  let collectedLengths: (readonly [PropertyKey, number])[] | undefined
  if (selection.collected) {
    collectedLengths = []
    for (const key of Reflect.ownKeys(selection.collected)) {
      const values = selection.collected[key]
      if (values) collectedLengths.push([key, values.length])
    }
  }
  return {
    mode: selection.mode,
    anonymous: selection.anonymous,
    named: selection.named,
    namedKeys,
    collected: selection.collected,
    collectedLengths,
  }
}

export function restoreSelection(selection: SelectionState, checkpoint: SelectionCheckpoint) {
  selection.mode = checkpoint.mode
  selection.anonymous = checkpoint.anonymous
  selection.named = checkpoint.named
  if (checkpoint.named && checkpoint.namedKeys) {
    const allowedNamed = new Set(checkpoint.namedKeys)
    for (const key of Reflect.ownKeys(checkpoint.named)) {
      if (!allowedNamed.has(key)) Reflect.deleteProperty(checkpoint.named, key)
    }
  }
  selection.collected = checkpoint.collected
  if (checkpoint.collected && checkpoint.collectedLengths) {
    const lengths = new Map<PropertyKey, number>(checkpoint.collectedLengths)
    for (const key of Reflect.ownKeys(checkpoint.collected)) {
      const savedLength = lengths.get(key)
      if (savedLength === undefined) {
        Reflect.deleteProperty(checkpoint.collected, key)
      } else {
        const values = checkpoint.collected[key]
        if (values) values.length = savedLength
      }
    }
  }
}

/**
 * Copies capture state before trying an alternative branch.
 *
 * Union patterns need speculative selection so a failed alternative does not leak
 * partial captures into the next alternative.
 *
 * @param selection - Current capture state.
 * @returns Independent capture state with the same payload.
 * @see https://github.com/DiegoGBrisa/ts-match/blob/main/docs/design.md#selection-semantics
 */
export function cloneSelection(selection: SelectionState): SelectionState {
  if (selection.mode === 'named') {
    return {
      mode: 'named',
      anonymous: undefined,
      named: cloneNamed(selection.named),
      collected: cloneCollected(selection.collected),
    }
  }
  if (selection.mode === 'anonymous') {
    return { mode: 'anonymous', anonymous: selection.anonymous, named: undefined, collected: undefined }
  }
  return { mode: 'none', anonymous: undefined, named: undefined, collected: undefined }
}

function cloneNamed(named: Record<PropertyKey, unknown> | undefined): Record<PropertyKey, unknown> | undefined {
  if (!named) return undefined
  return cloneSelectionRecord(named)
}

function cloneCollected(
  collected: Record<PropertyKey, unknown[]> | undefined,
): Record<PropertyKey, unknown[]> | undefined {
  if (!collected) return undefined
  const cloned = createSelectionRecord<unknown[]>()
  for (const key of Reflect.ownKeys(collected)) {
    const values = collected[key]
    if (values) defineSelectionProperty(cloned, key, [...values])
  }
  return cloned
}

function createSelectionRecord<T>(): Record<PropertyKey, T> {
  return {}
}

function cloneSelectionRecord<T>(record: Record<PropertyKey, T>): Record<PropertyKey, T> {
  const cloned = createSelectionRecord<T>()
  for (const key of Reflect.ownKeys(record)) defineSelectionProperty(cloned, key, record[key])
  return cloned
}

function defineSelectionProperty<T>(target: Record<PropertyKey, T>, key: PropertyKey, value: T) {
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  })
}

function copySelectionProperties<T>(target: Record<PropertyKey, unknown>, source: Record<PropertyKey, T> | undefined) {
  if (!source) return
  for (const key of Reflect.ownKeys(source)) defineSelectionProperty(target, key, source[key])
}

/**
 * Commits captures from a successful speculative branch.
 *
 * @param target - Capture state owned by the outer pattern attempt.
 * @param source - Capture state from the successful branch.
 * @see https://github.com/DiegoGBrisa/ts-match/blob/main/docs/design.md#selection-semantics
 */
export function commitSelection(target: SelectionState, source: SelectionState) {
  target.mode = source.mode
  if (source.mode === 'anonymous') {
    target.anonymous = source.anonymous
    target.named = undefined
    target.collected = undefined
    return
  }
  if (source.mode === 'named') {
    target.named = source.named
    target.collected = source.collected
    target.anonymous = undefined
    return
  }
  target.anonymous = undefined
  target.named = undefined
  target.collected = undefined
}

function selectionHasOwn(record: Record<PropertyKey, unknown> | undefined, name: PropertyKey) {
  return record !== undefined && Object.prototype.hasOwnProperty.call(record, name)
}

export function selectedPayload(selection: SelectionState): Record<PropertyKey, unknown> {
  const payload: Record<PropertyKey, unknown> = {}
  copySelectionProperties(payload, selection.named)
  copySelectionProperties(payload, selection.collected)
  return payload
}

/**
 * Records one anonymous `P.select()` payload.
 *
 * Anonymous selections cannot be mixed with named selections, and only one
 * anonymous selection may exist in a successful pattern.
 *
 * @param selection - Mutable capture state for this pattern attempt.
 * @param value - Runtime value to pass directly to the handler.
 * @throws {TypeError} When selection modes are mixed or duplicated.
 * @see https://github.com/DiegoGBrisa/ts-match#selections-change-the-handler-payload
 */
export function captureAnonymous(selection: SelectionState, value: unknown) {
  if (selection.mode === 'named') {
    throw new TypeError('P.select() cannot be mixed with named P.select(name) in the same pattern.')
  }
  if (selection.mode === 'anonymous') {
    throw new TypeError('Only one anonymous P.select() is allowed in a single pattern.')
  }
  selection.mode = 'anonymous'
  selection.anonymous = value
}

/**
 * Records one named `P.select(name)` payload.
 *
 * Named selections build the handler payload object. Duplicate names are rejected
 * inside a single successful match to avoid overwriting captured values.
 *
 * @param selection - Mutable capture state for this pattern attempt.
 * @param name - Capture key used in the handler payload object.
 * @param value - Runtime value to store under `name`.
 * @throws {TypeError} When selection modes are mixed or names are duplicated.
 * @see https://github.com/DiegoGBrisa/ts-match#selections-change-the-handler-payload
 */
export function captureNamed(selection: SelectionState, name: PropertyKey, value: unknown) {
  if (selection.mode === 'anonymous') {
    throw new TypeError('Named P.select(name) cannot be mixed with anonymous P.select() in the same pattern.')
  }
  selection.mode = 'named'
  selection.named ??= createSelectionRecord()
  if (selectionHasOwn(selection.named, name)) {
    throw new TypeError(`Duplicate named P.select(${String(name)}) in a single successful match.`)
  }
  if (selectionHasOwn(selection.collected, name)) {
    throw new TypeError(`P.select(${String(name)}) cannot use the same name as P.collect(...).`)
  }
  defineSelectionProperty(selection.named, name, value)
}

export function ensureCollected(selection: SelectionState, name: PropertyKey): unknown[] {
  if (selection.mode === 'anonymous') {
    throw new TypeError('P.collect(name, pattern) cannot be mixed with anonymous P.select() in the same pattern.')
  }
  if (selectionHasOwn(selection.named, name)) {
    throw new TypeError(`P.collect(${String(name)}, pattern) cannot use the same name as P.select(...).`)
  }
  selection.mode = 'named'
  selection.collected ??= createSelectionRecord()
  if (!selectionHasOwn(selection.collected, name)) defineSelectionProperty(selection.collected, name, [])
  const values = selection.collected[name]
  if (!values) throw new TypeError('P.collect(name, pattern) could not initialize collection capture.')
  return values
}

export function captureCollected(selection: SelectionState, name: PropertyKey, value: unknown) {
  ensureCollected(selection, name).push(value)
}

function mergeUnionAnonymousSelection(target: SelectionState, value: unknown) {
  if (target.mode === 'none') captureAnonymous(target, value)
  else if (target.mode === 'named') {
    throw new TypeError('P.select() cannot be mixed with named P.select(name) in the same pattern.')
  }
}

function mergeUnionNamedSelections(target: SelectionState, source: Record<PropertyKey, unknown> | undefined) {
  for (const key of Reflect.ownKeys(source ?? {})) {
    if (selectionHasOwn(target.collected, key)) {
      throw new TypeError(`P.select(${String(key)}) cannot use the same name as P.collect(...).`)
    }
    target.named ??= createSelectionRecord()
    if (!selectionHasOwn(target.named, key)) defineSelectionProperty(target.named, key, source?.[key])
  }
}

function mergeUnionCollectedSelections(target: SelectionState, source: Record<PropertyKey, unknown[]> | undefined) {
  for (const key of Reflect.ownKeys(source ?? {})) {
    if (selectionHasOwn(target.named, key)) {
      throw new TypeError(`P.collect(${String(key)}, pattern) cannot use the same name as P.select(...).`)
    }
    target.collected ??= createSelectionRecord()
    const values = source?.[key]
    if (!selectionHasOwn(target.collected, key) && values) {
      defineSelectionProperty(target.collected, key, [...values])
    }
  }
}

/** Merges one absent union alternative while keeping the first capture for duplicate names. */
export function mergeUnionAlternativeSelection(target: SelectionState, source: SelectionState) {
  if (source.mode === 'none') return
  if (source.mode === 'anonymous') {
    mergeUnionAnonymousSelection(target, source.anonymous)
    return
  }
  if (target.mode === 'anonymous') {
    throw new TypeError('Named P.select(name) cannot be mixed with anonymous P.select() in the same pattern.')
  }

  target.mode = 'named'
  mergeUnionNamedSelections(target, source.named)
  mergeUnionCollectedSelections(target, source.collected)
}

/** Adds isolated captures to an outer pattern state using the normal collision rules. */
export function appendSelectionCaptures(target: SelectionState, source: SelectionState) {
  if (source.mode === 'none') return
  if (source.mode === 'anonymous') {
    captureAnonymous(target, source.anonymous)
    return
  }

  for (const key of Reflect.ownKeys(source.named ?? {})) captureNamed(target, key, source.named?.[key])
  for (const key of Reflect.ownKeys(source.collected ?? {})) {
    const targetValues = ensureCollected(target, key)
    const sourceValues = source.collected?.[key]
    if (sourceValues) targetValues.push(...sourceValues)
  }
}
