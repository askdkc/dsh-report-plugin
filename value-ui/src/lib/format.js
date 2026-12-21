/**
 * Number and unit formatting for rendered values.
 *
 * The document only ever names a *shape* of value (`currency`, `number`,
 * `percent`, `compact`) and an optional unit; the locale decides the digits,
 * the separators and the currency symbol. Nothing here guesses a currency:
 * `currency` defaults to JPY only because the bundled demo is priced in yen,
 * and a document can always name another ISO code.
 */

/** Default currency when a document asks for `currency` without naming one. */
const DEFAULT_CURRENCY = 'JPY'

/** Fraction digits per format: money is whole-unit, ratios keep two places. */
const FORMAT_FRACTION_DIGITS = {
  currency: 0,
  number: 0,
  percent: 1,
  compact: 1,
}

/**
 * A ready `Intl.NumberFormat`, cached because a report formats the same value
 * shape on every slider move.
 */
const formatterCache = new Map()

/**
 * Build or reuse a formatter.
 * @param {string} locale - BCP 47 tag of the document.
 * @param {object} options - `Intl.NumberFormat` options plus a cache key.
 * @param {string} key - cache key distinguishing the options.
 * @returns {Intl.NumberFormat} the formatter.
 */
function formatterOf(locale, options, key) {
  const cacheKey = `${locale}\u0000${key}`
  const cached = formatterCache.get(cacheKey)
  if (cached !== undefined) return cached
  let built
  try {
    built = new Intl.NumberFormat(locale, options)
  } catch {
    // An unsupported locale tag or currency must not break a whole report.
    built = new Intl.NumberFormat('en', options)
  }
  formatterCache.set(cacheKey, built)
  return built
}

/**
 * Read the digits one format shows, keeping integers free of a trailing `.0`.
 * @param {string|undefined} format - the document's format name.
 * @returns {number} the maximum fraction digits.
 */
function fractionDigitsOf(format) {
  return FORMAT_FRACTION_DIGITS[format] ?? 2
}

/**
 * Format one computed value.
 * @param {number} value - the value to show.
 * @param {object} [shape] - `{format, currency, unit, locale}`.
 * @returns {string} the display string, or an em dash when it is not finite.
 */
export function formatValue(value, shape = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const locale = shape.locale ?? 'ja'
  const format = shape.format ?? 'number'
  const digits = fractionDigitsOf(format)
  let text
  if (format === 'measured') {
    text = formatterOf(locale, { maximumSignificantDigits: 17 }, 'measured').format(value)
  } else if (format === 'currency') {
    const currency = shape.currency ?? DEFAULT_CURRENCY
    text = formatterOf(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
      // Yen has no minor unit; other currencies keep their own defaults.
      currencyDisplay: 'narrowSymbol',
    }, `currency:${currency}:${digits}`).format(value)
  } else if (format === 'percent') {
    // A percent value is already in percent units: 40 is 40%, not 4000%.
    text = formatterOf(locale, { maximumFractionDigits: digits }, `percent:${digits}`).format(value) + '%'
  } else if (format === 'compact') {
    text = formatterOf(locale, { notation: 'compact', maximumFractionDigits: digits }, `compact:${digits}`).format(value)
  } else {
    text = formatterOf(locale, { maximumFractionDigits: digits }, `number:${digits}`).format(value)
  }
  return shape.unit ? `${text}${shape.unit}` : text
}

/**
 * Round to a fixed number of decimals without binary drift in the last digit.
 * @param {number} value - the value to round.
 * @param {number} digits - fraction digits to keep.
 * @returns {number} the rounded value.
 */
export function roundTo(value, digits) {
  const factor = 10 ** digits
  return Math.round((value + Number.EPSILON) * factor) / factor
}
