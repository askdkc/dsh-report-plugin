/**
 * A2UI v1.0 agent-to-renderer messages reduced into an immutable client
 * state. Only the declarative protocol is implemented: components are plain
 * data records, never executable code.
 */
import { deletePointer, normalizePointer, setPointer } from './pointer.js'

import { A2uiError } from './errors.js'
export { A2uiError }

/** Message kinds accepted from an agent. */
export const AGENT_MESSAGES = ['createSurface', 'updateComponents', 'updateDataModel', 'deleteSurface', 'callRendererFunction', 'agentFunctionResponse']

/** The only protocol version this renderer implements. */
export const PROTOCOL_VERSION = '1.0'

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Empty client state. */
export function createState() {
  return { version: PROTOCOL_VERSION, surfaces: {}, order: [] }
}

/**
 * Turn a parsed fence value into an ordered message list.
 * Accepts one envelope, an array of envelopes, or `{ messages: [...] }`.
 */
export function collectMessages(payload) {
  if (Array.isArray(payload)) return payload
  if (isPlainObject(payload) && Array.isArray(payload.messages)) return payload.messages
  return [payload]
}

/**
 * Parse the text of an `a2ui` fence into messages.
 * @throws {A2uiError} when the fence is not valid JSON.
 */
export function parseFence(text) {
  let payload
  try {
    payload = JSON.parse(text)
  } catch (error) {
    throw new A2uiError('INVALID_JSON', `The a2ui block is not valid JSON: ${error.message}`)
  }
  return collectMessages(payload)
}

function checkEnvelope(message) {
  if (!isPlainObject(message)) throw new A2uiError('VALIDATION_FAILED', 'Each A2UI message must be a JSON object')
  if (message.version !== undefined && message.version !== PROTOCOL_VERSION) {
    throw new A2uiError('UNSUPPORTED_VERSION', `Unsupported A2UI version "${message.version}"; this renderer implements ${PROTOCOL_VERSION}`)
  }
  const kinds = AGENT_MESSAGES.filter(kind => kind in message)
  if (kinds.length !== 1) {
    throw new A2uiError('VALIDATION_FAILED', 'A message must contain exactly one A2UI message key')
  }
  return kinds[0]
}

function copySurface(surface) {
  return { ...surface, components: { ...surface.components }, componentOrder: surface.componentOrder.slice() }
}

function requireSurface(state, surfaceId) {
  if (typeof surfaceId !== 'string' || surfaceId === '') {
    throw new A2uiError('VALIDATION_FAILED', 'surfaceId must be a non-empty string')
  }
  const surface = state.surfaces[surfaceId]
  if (!surface) throw new A2uiError('SURFACE_NOT_FOUND', `Surface "${surfaceId}" does not exist`)
  return surface
}

function upsertComponents(surface, list) {
  if (!Array.isArray(list)) throw new A2uiError('VALIDATION_FAILED', 'components must be an array')
  for (const component of list) {
    if (!isPlainObject(component) || typeof component.id !== 'string' || component.id === '') {
      throw new A2uiError('VALIDATION_FAILED', 'Each component needs a non-empty string id')
    }
    if (typeof component.component !== 'string' || component.component === '') {
      throw new A2uiError('VALIDATION_FAILED', `Component "${component.id}" needs a component type`)
    }
    if (component.component === 'Surface') {
      throw new A2uiError('VALIDATION_FAILED', 'The Surface container cannot be modified with updateComponents')
    }
    if (!(component.id in surface.components)) surface.componentOrder.push(component.id)
    surface.components[component.id] = component
  }
}

/**
 * Apply one agent message. Pure: returns a new state, leaving the input untouched.
 * @throws {A2uiError} for protocol violations.
 */
export function reduce(state, message) {
  const kind = checkEnvelope(message)
  const body = message[kind]
  if (!isPlainObject(body)) throw new A2uiError('VALIDATION_FAILED', `${kind} must be an object`)

  if (kind === 'deleteSurface') {
    const surfaceId = body.surfaceId
    if (typeof surfaceId !== 'string') throw new A2uiError('VALIDATION_FAILED', 'deleteSurface needs a surfaceId')
    if (!(surfaceId in state.surfaces)) return state
    const surfaces = { ...state.surfaces }
    delete surfaces[surfaceId]
    return { ...state, surfaces, order: state.order.filter(id => id !== surfaceId) }
  }

  if (kind === 'createSurface') {
    const surfaceId = body.surfaceId
    if (typeof surfaceId !== 'string' || surfaceId === '') {
      throw new A2uiError('VALIDATION_FAILED', 'createSurface needs a non-empty surfaceId')
    }
    if (surfaceId in state.surfaces) {
      throw new A2uiError('INTEGRITY_ERROR', `Surface "${surfaceId}" already exists; delete it before creating it again`)
    }
    if (body.catalogId !== undefined && typeof body.catalogId !== 'string') {
      throw new A2uiError('VALIDATION_FAILED', 'catalogId must be a string')
    }
    const surface = {
      surfaceId,
      catalogId: body.catalogId,
      sendDataModel: body.sendDataModel === true,
      components: {},
      componentOrder: [],
      dataModel: isPlainObject(body.dataModel) ? structuredCloneSafe(body.dataModel) : {},
    }
    if (body.components !== undefined) upsertComponents(surface, body.components)
    return {
      ...state,
      surfaces: { ...state.surfaces, [surfaceId]: surface },
      order: [...state.order, surfaceId],
    }
  }

  if (kind === 'updateComponents') {
    const current = requireSurface(state, body.surfaceId)
    const surface = copySurface(current)
    upsertComponents(surface, body.components)
    return { ...state, surfaces: { ...state.surfaces, [surface.surfaceId]: surface } }
  }

  if (kind === 'updateDataModel') {
    const current = requireSurface(state, body.surfaceId)
    if (!('value' in body)) throw new A2uiError('VALIDATION_FAILED', 'updateDataModel needs a value')
    const path = normalizePointer(body.path)
    let dataModel
    if (path === '') dataModel = structuredCloneSafe(body.value)
    else dataModel = body.value === null
      ? deletePointer(current.dataModel ?? {}, path)
      : setPointer(current.dataModel ?? {}, path, structuredCloneSafe(body.value))
    return { ...state, surfaces: { ...state.surfaces, [current.surfaceId]: { ...current, dataModel } } }
  }

  // callRendererFunction / agentFunctionResponse belong to a bidirectional
  // transport. A static chat fence has no such transport, so refuse them.
  throw new A2uiError('NOT_SUPPORTED', `${kind} needs a bidirectional transport, which the chat fence does not provide`)
}

function structuredCloneSafe(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

/**
 * Apply a whole message list, collecting per-message errors so one malformed
 * message never hides the parts of the surface that are still valid.
 * @returns {{ state: object, errors: { code: string, message: string }[] }}
 */
export function buildState(messages) {
  let state = createState()
  const errors = []
  for (const message of messages) {
    try {
      state = reduce(state, message)
    } catch (error) {
      if (!(error instanceof A2uiError)) throw error
      errors.push({ code: error.code, message: error.message })
    }
  }
  return { state, errors }
}

/**
 * Compute the next state after a two-way binding write from an input.
 * @param state - current client state.
 * @param surfaceId - owning surface.
 * @param pointer - absolute JSON pointer inside the data model.
 * @param value - value written by the control.
 */
export function setData(state, surfaceId, pointer, value) {
  const surface = state.surfaces[surfaceId]
  if (!surface) return state
  const dataModel = setPointer(surface.dataModel ?? {}, pointer, value)
  return { ...state, surfaces: { ...state.surfaces, [surfaceId]: { ...surface, dataModel } } }
}
