/**
 * Dynamic value resolution: data bindings (`@path`), catalog function calls
 * (`@call`), literal structures, and `formatString` interpolation.
 */
import { ExpressionError, A2uiError } from './errors.js'
import { getPointer, resolvePointer } from './pointer.js'
import {
  createFunctions, isDataBinding, isFunctionCall, isPlainObject, isValidationResult, toBoolean, toNumber,
} from './functions.js'

const tables = new Map()

function functionsFor(locale) {
  const key = locale || 'en-US'
  if (!tables.has(key)) tables.set(key, createFunctions(key))
  return tables.get(key)
}

/** Read a data binding path against the evaluation scope. */
export function readBinding(path, ctx) {
  const pointer = resolvePointer(ctx.scopePath, path)
  return getPointer(ctx.surface?.dataModel, pointer)
}

/** Absolute pointer a raw binding prop writes to, or null when it is not a binding. */
export function bindingPointer(raw, ctx) {
  if (!isDataBinding(raw)) return null
  return resolvePointer(ctx.scopePath, raw['@path'])
}

/** Resolve a literal object, honouring `@@` escapes and rejecting unknown directives. */
function resolvePlainObject(value, ctx) {
  const result = {}
  for (const [key, raw] of Object.entries(value)) {
    let name = key
    if (key.startsWith('@@')) name = key.slice(1)
    else if (key.startsWith('@')) throw new ExpressionError(`Unknown protocol directive "${key}"`)
    result[name] = resolveValue(raw, ctx)
  }
  return result
}

/**
 * Resolve a DynamicValue: literals pass through, bindings read the data
 * model, calls run catalog functions, literal containers resolve recursively.
 */
export function resolveValue(value, ctx) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(item => resolveValue(item, ctx))
  if (isDataBinding(value)) return readBinding(value['@path'], ctx)
  if (isFunctionCall(value)) return invokeFunction(value, ctx)
  return resolvePlainObject(value, ctx)
}

/** Resolve a value, returning the fallback when evaluation throws. */
export function resolveOr(value, ctx, fallback = undefined) {
  try {
    return resolveValue(value, ctx)
  } catch {
    return fallback
  }
}

/** Call a catalog function or the universal `@index`. Arguments are already resolved. */
export function callFunction(name, args, ctx) {
  if (name === '@index') {
    if (ctx.index === undefined || ctx.index === null) {
      throw new ExpressionError('@index is only available inside a list template')
    }
    const offset = args.offset === undefined ? 0 : toNumber(args.offset)
    return ctx.index + (Number.isFinite(offset) ? offset : 0)
  }
  const impl = functionsFor(ctx.locale)[name]
  if (!impl) {
    if (name.startsWith('@')) throw new ExpressionError(`Unknown system function "${name}"`)
    throw new ExpressionError(`Unknown function "${name}"`)
  }
  const callCtx = { ...ctx, interpolate: text => interpolateString(text, ctx) }
  return impl(args, callCtx)
}

/** Resolve arguments of a FunctionCall object and invoke it. */
export function invokeFunction(ref, ctx) {
  const name = ref['@call']
  const rawArgs = isPlainObject(ref.args) ? ref.args : {}
  const args = {}
  for (const [key, raw] of Object.entries(rawArgs)) args[key] = resolveValue(raw, ctx)
  return callFunction(name, args, ctx)
}

function findClosingBrace(text, start) {
  let depth = 1
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (char === "'" || char === '"') {
      const quote = char
      index += 1
      while (index < text.length && text[index] !== quote) {
        if (text[index] === '\\') index += 1
        index += 1
      }
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function readQuoted(text, start) {
  const quote = text[start]
  let value = ''
  let index = start + 1
  while (index < text.length) {
    const char = text[index]
    if (char === '\\') {
      const next = text[index + 1]
      value += next === 'n' ? '\n' : next === 't' ? '\t' : next ?? ''
      index += 2
      continue
    }
    if (char === quote) return { value, end: index }
    value += char
    index += 1
  }
  throw new ExpressionError('Unterminated string literal in interpolation')
}

function splitTopLevel(text, separator) {
  const parts = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === "'" || char === '"') {
      index = readQuoted(text, index).end
      continue
    }
    if (char === '(' || char === '{' || char === '[') depth += 1
    else if (char === ')' || char === '}' || char === ']') depth -= 1
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, index))
      start = index + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

function findTopLevel(text, wanted) {
  let depth = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === "'" || char === '"') {
      index = readQuoted(text, index).end
      continue
    }
    if (char === '(' || char === '{' || char === '[') depth += 1
    else if (char === ')' || char === '}' || char === ']') depth -= 1
    else if (char === wanted && depth === 0) return index
  }
  return -1
}

function parseArgValue(text, ctx) {
  const source = text.trim()
  if (source === '') throw new ExpressionError('Empty function argument')
  if (source.startsWith('${')) {
    const end = findClosingBrace(source, 2)
    if (end === source.length - 1) return resolveExpression(source.slice(2, end), ctx)
    throw new ExpressionError(`Malformed nested expression "${source}"`)
  }
  if (source[0] === "'" || source[0] === '"') {
    const quoted = readQuoted(source, 0)
    if (quoted.end !== source.length - 1) throw new ExpressionError(`Malformed string argument "${source}"`)
    return quoted.value
  }
  if (source === 'true') return true
  if (source === 'false') return false
  if (source === 'null') return null
  if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(source)) return Number(source)
  if (source.includes('(')) return resolveExpression(source, ctx)
  return readBinding(source, ctx)
}

function parseArguments(source, ctx) {
  const trimmed = source.trim()
  if (trimmed === '') return {}
  const args = {}
  for (const part of splitTopLevel(trimmed, ',')) {
    const colon = findTopLevel(part, ':')
    if (colon === -1) throw new ExpressionError(`Function argument "${part.trim()}" needs a name`)
    const name = part.slice(0, colon).trim().replace(/^['"]|['"]$/gu, '')
    if (!/^[A-Za-z_][\w-]*$/u.test(name)) throw new ExpressionError(`Invalid argument name "${name}"`)
    args[name] = parseArgValue(part.slice(colon + 1), ctx)
  }
  return args
}

function resolveExpression(source, ctx) {
  const text = source.trim()
  if (text === '') throw new ExpressionError('Empty interpolation expression')
  const open = text.indexOf('(')
  if (open > 0 && text.endsWith(')')) {
    const name = text.slice(0, open).trim()
    if (/^@?[A-Za-z_][\w]*$/u.test(name)) {
      // Confirm the opening parenthesis closes at the very end.
      let depth = 0
      let closeAt = -1
      for (let index = open; index < text.length; index += 1) {
        const char = text[index]
        if (char === "'" || char === '"') {
          index = readQuoted(text, index).end
          continue
        }
        if (char === '(') depth += 1
        else if (char === ')') {
          depth -= 1
          if (depth === 0) { closeAt = index; break }
        }
      }
      if (closeAt === text.length - 1) {
        return callFunction(name, parseArguments(text.slice(open + 1, -1), ctx), ctx)
      }
    }
  }
  return readBinding(text, ctx)
}

/**
 * Interpolate `${...}` expressions in a string. `\${` produces a literal `${`.
 */
export function interpolateString(template, ctx) {
  const text = String(template ?? '')
  let output = ''
  let index = 0
  while (index < text.length) {
    if (text.startsWith('\\${', index)) {
      output += '${'
      index += 3
      continue
    }
    if (text[index] === '$' && text[index + 1] === '{') {
      const end = findClosingBrace(text, index + 2)
      if (end === -1) {
        output += text.slice(index)
        break
      }
      output += toText(resolveExpression(text.slice(index + 2, end), ctx))
      index = end + 1
      continue
    }
    output += text[index]
    index += 1
  }
  return output
}

function toText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value) ?? String(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

/**
 * Evaluate `@checks` on a component. Returns the list of failing checks;
 * an empty list means the component is valid.
 * @returns {{ valid: boolean, message?: string, severity?: string }[]}
 */
export function evaluateChecks(checks, ctx) {
  if (!Array.isArray(checks)) return []
  const failures = []
  for (const rule of checks) {
    if (!isPlainObject(rule) || !('condition' in rule)) continue
    let result
    try {
      result = resolveValue(rule.condition, ctx)
    } catch (error) {
      if (!(error instanceof A2uiError)) throw error
      failures.push({ valid: false, message: rule.message ?? error.message, severity: 'error' })
      continue
    }
    if (isValidationResult(result)) {
      if (result.valid) continue
      const fromCall = isFunctionCall(rule.condition)
      const message = fromCall
        ? (rule.message ?? result.message ?? 'Invalid value')
        : (result.message ?? rule.message ?? 'Invalid value')
      failures.push({ valid: false, message, severity: result.severity ?? 'error', code: result.code })
      continue
    }
    if (toBoolean(result)) continue
    failures.push({ valid: false, message: rule.message ?? 'Invalid value', severity: 'error' })
  }
  return failures
}
