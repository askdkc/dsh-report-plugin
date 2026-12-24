/**
 * JSON Pointer (RFC 6901) helpers with the A2UI path normalisation and
 * scope-relative resolution. A pointer is represented as '' for the root or
 * '/a/b' for a nested location; array indices are plain decimal segments.
 */

/** Escape one reference token for inclusion in a pointer. */
export function escapeToken(token) {
  return String(token).replaceAll('~', '~0').replaceAll('/', '~1')
}

/** Unescape one reference token. */
export function unescapeToken(token) {
  return String(token).replaceAll('~1', '/').replaceAll('~0', '~')
}

/**
 * Normalise a pointer: leading slash, collapsed duplicate slashes, no
 * trailing slash. Empty, '.', and '/' all address the root.
 */
export function normalizePointer(pointer) {
  if (pointer === undefined || pointer === null || pointer === '' || pointer === '.') return ''
  let text = String(pointer)
  if (!text.startsWith('/')) text = `/${text}`
  const segments = text.split('/').filter(segment => segment !== '')
  return segments.length === 0 ? '' : `/${segments.join('/')}`
}

/** Split a pointer into unescaped tokens. */
export function parsePointer(pointer) {
  const normal = normalizePointer(pointer)
  if (normal === '') return []
  return normal.slice(1).split('/').map(unescapeToken)
}

/** Build a normalised pointer from unescaped tokens. */
export function buildPointer(tokens) {
  if (tokens.length === 0) return ''
  return `/${tokens.map(escapeToken).join('/')}`
}

/**
 * Resolve a binding path against a collection scope.
 * Absolute paths start at the model root; relative paths start at the scope.
 */
export function resolvePointer(scope, path) {
  if (path === undefined || path === null) return normalizePointer(scope)
  const text = String(path)
  if (text === '' || text === '.') return normalizePointer(scope)
  if (text.startsWith('/')) return normalizePointer(text)
  const base = normalizePointer(scope)
  return normalizePointer(`${base}/${text}`)
}

/** Append a child token to a scope pointer. */
export function childPointer(scope, token) {
  const base = normalizePointer(scope)
  return `${base}/${escapeToken(token)}`
}

/**
 * Read the value at a pointer.
 * @returns the value, or undefined when the path is absent.
 */
export function getPointer(root, pointer) {
  const tokens = parsePointer(pointer)
  let current = root
  for (const token of tokens) {
    if (current === null || current === undefined) return undefined
    if (Array.isArray(current)) {
      if (!/^(0|[1-9]\d*)$/.test(token)) return undefined
      current = current[Number(token)]
    } else if (typeof current === 'object') {
      if (!Object.prototype.hasOwnProperty.call(current, token)) return undefined
      current = current[token]
    } else {
      return undefined
    }
  }
  return current
}

function shallowCloneContainer(container) {
  if (Array.isArray(container)) return container.slice()
  if (container !== null && typeof container === 'object') return { ...container }
  return {}
}

/**
 * Immutably write a value at a pointer, creating intermediate containers on
 * demand. Array indices extend the array where needed.
 * @returns the next root value.
 */
export function setPointer(root, pointer, value) {
  const tokens = parsePointer(pointer)
  if (tokens.length === 0) return value
  const nextRoot = shallowCloneContainer(root)
  let current = nextRoot
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    const last = index === tokens.length - 1
    const isArray = Array.isArray(current)
    const key = isArray ? (/^(0|[1-9]\d*)$/.test(token) ? Number(token) : token) : token
    if (last) {
      if (isArray && key === '-') current.push(value)
      else current[key] = value
      return nextRoot
    }
    const nextToken = tokens[index + 1]
    let child = current[key]
    if (child === null || typeof child !== 'object') {
      child = /^(0|[1-9]\d*)$/.test(nextToken) ? [] : {}
    }
    const copied = shallowCloneContainer(child)
    if (isArray && typeof key === 'number') {
      while (current.length <= key) current.push(undefined)
    }
    current[key] = copied
    current = copied
  }
  return nextRoot
}

/**
 * Immutably remove the location a pointer addresses. Removing the root
 * yields undefined.
 */
export function deletePointer(root, pointer) {
  const tokens = parsePointer(pointer)
  if (tokens.length === 0) return undefined
  const nextRoot = shallowCloneContainer(root)
  let current = nextRoot
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const token = tokens[index]
    if (current === null || typeof current !== 'object') return nextRoot
    const isArray = Array.isArray(current)
    const key = isArray && /^(0|[1-9]\d*)$/.test(token) ? Number(token) : token
    const child = current[key]
    if (child === null || typeof child !== 'object') return nextRoot
    const copied = shallowCloneContainer(child)
    current[key] = copied
    current = copied
  }
  const last = tokens[tokens.length - 1]
  if (Array.isArray(current) && /^(0|[1-9]\d*)$/.test(last)) {
    const position = Number(last)
    if (position < current.length) current.splice(position, 1)
  } else if (current !== null && typeof current === 'object') {
    delete current[last]
  }
  return nextRoot
}
