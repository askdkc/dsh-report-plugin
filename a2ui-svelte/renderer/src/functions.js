/**
 * Basic-catalog functions and value coercion for the A2UI v1.0 renderer.
 * Every function here is renderer-side and pure except `openUrl`, which is
 * gated on an active user gesture.
 */
import { ExpressionError } from './errors.js'

const DEFAULT_LOCALE = 'en-US'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u
const DATE_TOKENS = /'(?:''|[^'])*'|yyyy|yy|MMMM|MMM|MM|M|EEEE|EEE|E|dd|d|HH|H|hh|h|mm|m|ss|s|a/gu

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** True for a `{"@path": "..."}` data binding object. */
export function isDataBinding(value) {
  return isPlainObject(value) && typeof value['@path'] === 'string'
}

/** True for a `{"@call": "..."}` function call object. */
export function isFunctionCall(value) {
  return isPlainObject(value) && typeof value['@call'] === 'string'
}

/** True for a ValidationResult: an object carrying a boolean `valid`. */
export function isValidationResult(value) {
  return isPlainObject(value) && typeof value.valid === 'boolean'
}

/** Convert any resolved value into display text as the spec describes. */
export function toDisplayString(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value) ?? String(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

/** Coerce a resolved value to a boolean (DynamicBoolean rules). */
export function toBoolean(value) {
  if (typeof value === 'boolean') return value
  if (isValidationResult(value)) return value.valid
  if (typeof value === 'string') {
    const lower = value.toLowerCase()
    if (lower === 'true') return true
    if (lower === 'false') return false
    return false
  }
  if (typeof value === 'number') return value !== 0
  return false
}

/** Coerce a resolved value to a number; NaN when it is not numeric. */
export function toNumber(value) {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return Number(value.trim())
  return Number.NaN
}

/** Clamp a `decimals` argument to the Intl fraction-digit range. */
function fractionDigits(raw) {
  if (raw === undefined || raw === null) return undefined
  const number = toNumber(raw)
  if (!Number.isFinite(number)) return undefined
  return Math.min(20, Math.max(0, Math.trunc(number)))
}

function resolveLocale(locale) {
  if (!locale) return DEFAULT_LOCALE
  try {
    return Intl.NumberFormat.supportedLocalesOf(locale).length > 0 ? locale : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

/** A regex pattern must stay inside a conservative, linear-time-friendly subset. */
function compileGuardedRegex(pattern) {
  if (typeof pattern !== 'string') throw new ExpressionError('regex pattern must be a string')
  if ([...pattern].length > 256) throw new ExpressionError('regex pattern is longer than 256 code points')
  if (/\\[1-9]|\\k<|\(\?<|\\[pP]\{|\(\?[imsx-]/u.test(pattern)) {
    throw new ExpressionError('regex pattern uses a construct outside the A2UI regex dialect')
  }
  // Nested quantifiers such as (a+)+ or (a{1,2})* are rejected outright.
  if (/\((?:\?:)?[^()]*[+*][^()]*\)\s*(?:[+*]|\{\d+(?:,\d*)?\})/u.test(pattern)) {
    throw new ExpressionError('regex pattern nests a quantifier inside a repeated group')
  }
  if (/(?:\*\s*[+*]|\+\s*[+*]|\*\s*\{|\+\s*\{)/u.test(pattern)) {
    throw new ExpressionError('regex pattern chains quantifiers')
  }
  try {
    return new RegExp(pattern, 'u')
  } catch (error) {
    throw new ExpressionError(`invalid regex pattern: ${error.message}`)
  }
}

function validation(valid, message) {
  return message === undefined ? { valid } : { valid, message }
}

function parseDate(raw) {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (text === '') return null
  let normalised = text.replace(/^(\d{4}-\d{2}-\d{2})(?=$|[Zz]|[+-])/u, '$1T00:00:00')
  normalised = normalised.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:)/u, '$1T$2')
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(normalised)) normalised += 'Z'
  const date = new Date(normalised)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDateValue(value, pattern, locale) {
  const date = parseDate(value)
  if (!date) return ''
  if (pattern === 'ISO') return date.toISOString()
  const monthsLong = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2021, month, 15))))
  const monthsShort = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2021, month, 15))))
  const weekdaysLong = Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2021, 2, 1 + day))))
  const weekdaysShort = Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2021, 2, 1 + day))))
  const pad = (number, width = 2) => String(number).padStart(width, '0')
  const hours = date.getUTCHours()
  const weekday = (date.getUTCDay() + 6) % 7
  return pattern.replace(DATE_TOKENS, token => {
    if (token.startsWith("'")) return token === "''" ? "'" : token.slice(1, -1).replaceAll("''", "'")
    switch (token) {
      case 'yyyy': return String(date.getUTCFullYear())
      case 'yy': return pad(date.getUTCFullYear() % 100)
      case 'MMMM': return monthsLong[date.getUTCMonth()]
      case 'MMM': return monthsShort[date.getUTCMonth()]
      case 'MM': return pad(date.getUTCMonth() + 1)
      case 'M': return String(date.getUTCMonth() + 1)
      case 'EEEE': return weekdaysLong[weekday]
      case 'EEE':
      case 'E': return weekdaysShort[weekday]
      case 'dd': return pad(date.getUTCDate())
      case 'd': return String(date.getUTCDate())
      case 'HH': return pad(hours)
      case 'H': return String(hours)
      case 'hh': return pad(hours % 12 || 12)
      case 'h': return String(hours % 12 || 12)
      case 'mm': return pad(date.getUTCMinutes())
      case 'm': return String(date.getUTCMinutes())
      case 'ss': return pad(date.getUTCSeconds())
      case 's': return String(date.getUTCSeconds())
      case 'a': return hours < 12 ? 'AM' : 'PM'
      default: return token
    }
  })
}

/**
 * Build the function table for one locale.
 * Functions receive already-resolved arguments and the evaluation context.
 */
export function createFunctions(locale) {
  const loc = resolveLocale(locale)
  const pluralRules = new Intl.PluralRules(loc)
  return {
    required(args) {
      const value = args.value
      const present = value !== null && value !== undefined && value !== ''
        && !(Array.isArray(value) && value.length === 0)
        && !(typeof value === 'number' && Number.isNaN(value))
      return validation(present, present ? undefined : 'This field is required')
    },
    regex(args) {
      const value = toDisplayString(args.value)
      if ([...value].length > 4096) return validation(false)
      return validation(compileGuardedRegex(args.pattern).test(value))
    },
    length(args) {
      const value = args.value
      const size = typeof value === 'string' || Array.isArray(value) ? value.length : 0
      const min = args.min === undefined ? undefined : Number(args.min)
      const max = args.max === undefined ? undefined : Number(args.max)
      const ok = (min === undefined || size >= min) && (max === undefined || size <= max)
      return validation(ok, ok ? undefined : `Length must be between ${min ?? 0} and ${max ?? '∞'}`)
    },
    numeric(args) {
      const value = toNumber(args.value)
      const min = args.min === undefined ? undefined : toNumber(args.min)
      const max = args.max === undefined ? undefined : toNumber(args.max)
      let ok = Number.isFinite(value)
      if (ok && min !== undefined) ok = value >= min
      if (ok && max !== undefined) ok = value <= max
      return validation(ok, ok ? undefined : 'Value must be a number within the allowed range')
    },
    email(args) {
      const valid = EMAIL.test(toDisplayString(args.value))
      return validation(valid, valid ? undefined : 'Enter a valid email address')
    },
    formatString(args, ctx) {
      return ctx.interpolate(toDisplayString(args.value))
    },
    formatNumber(args) {
      const number = toNumber(args.value)
      if (!Number.isFinite(number)) return ''
      const decimals = fractionDigits(args.decimals)
      const grouping = typeof args.grouping === 'boolean' ? args.grouping : undefined
      return new Intl.NumberFormat(loc, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: grouping,
      }).format(number)
    },
    formatCurrency(args) {
      const number = toNumber(args.value)
      const code = typeof args.currency === 'string' ? args.currency.trim().toUpperCase() : ''
      if (!Number.isFinite(number) || code === '') return ''
      const decimals = fractionDigits(args.decimals)
      const grouping = typeof args.grouping === 'boolean' ? args.grouping : undefined
      const fraction = decimals === undefined ? {} : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
      try {
        return new Intl.NumberFormat(loc, { style: 'currency', currency: code, ...fraction, useGrouping: grouping }).format(number)
      } catch {
        return `${code} ${new Intl.NumberFormat(loc, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouping }).format(number)}`
      }
    },
    formatDate(args) {
      if (args.value === null || args.value === undefined || args.value === '') return ''
      return formatDateValue(args.value, String(args.format || 'yyyy-MM-dd'), loc)
    },
    pluralize(args) {
      const number = toNumber(args.value)
      let category
      if (number === 0 && args.zero !== undefined) category = 'zero'
      else if (number === 1 && args.one !== undefined) category = 'one'
      else if (number === 2 && args.two !== undefined) category = 'two'
      else if (!Number.isFinite(number)) category = 'other'
      else category = pluralRules.select(number)
      const chosen = args[category] ?? (category === 'zero' ? args.other : args.other)
      return toDisplayString(chosen ?? args.other ?? '')
    },
    openUrl(args, ctx) {
      if (!ctx.userGesture) throw new ExpressionError('openUrl requires a user gesture')
      ctx.openUrl(toDisplayString(args.url))
      return undefined
    },
    and(args) {
      const values = Array.isArray(args.values) ? args.values : []
      return values.every(toBoolean)
    },
    or(args) {
      const values = Array.isArray(args.values) ? args.values : []
      return values.some(toBoolean)
    },
    not(args) {
      return !toBoolean(args.value)
    },
  }
}

/** Names implemented by the basic catalog plus the universal system function. */
export const BASIC_FUNCTION_NAMES = Object.freeze([
  '@index', 'required', 'regex', 'length', 'numeric', 'email', 'formatString', 'formatNumber',
  'formatCurrency', 'formatDate', 'pluralize', 'openUrl', 'and', 'or', 'not',
])
