/**
 * The document model: inputs, derived values, and the resolved numbers a
 * rendered element shows.
 *
 * Every input is a number, whatever control draws it — a slider, a number box,
 * a select whose options carry numeric values, or a switch that resolves to 1
 * or 0. That keeps one state shape and one expression scope, so a control can
 * never disagree with what a formula reads.
 *
 * Resolution is dependency-ordered and cycle-detecting: a document that refers
 * to a derived value defined later still computes, and one that refers to
 * itself becomes a per-element diagnostic instead of a hang.
 */
import { compile, ExpressionError } from './expression.js'

/** A document problem attached to the element that could not be rendered. */
export class DocumentProblem extends Error {
  /**
   * @param {string} code - stable identifier the UI can branch on.
   * @param {string} message - what is wrong, in the report author's terms.
   * @param {string} [path] - where in the document it is.
   */
  constructor(code, message, path) {
    super(message)
    this.name = 'DocumentProblem'
    this.code = code
    this.path = path
  }
}

/** Read a finite number, or undefined for anything else. */
export function finiteOr(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * Names that match the identifier pattern but must never become scope keys.
 *
 * The scope is a plain object, so `__proto__` assigned through a computed key
 * would reach the prototype chain and `constructor`/`prototype` would read it.
 * Nothing in a report legitimately needs these names.
 */
const RESERVED_NAMES = new Set(['__proto__', 'constructor', 'prototype'])

/**
 * Whether a name is safe to use as a scope key.
 * @param {string} name - the candidate identifier.
 * @returns {boolean} true when it is a plain identifier this module allows.
 */
export function isScopeName(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) && !RESERVED_NAMES.has(name)
}

/**
 * Read one input declaration into its runtime shape.
 *
 * Bounds are normalised here rather than at render time so a range input never
 * receives `min > max` (which some browsers silently send to the top of the
 * scale) and a number input never receives an unsteppable range.
 * @param {object} input - the declaration from the document.
 * @param {number} index - its position, for the error path.
 * @returns {object} the normalised input.
 */
function readInput(input, index) {
  const path = `inputs[${index}]`
  if (typeof input !== 'object' || input === null) {
    throw new DocumentProblem('input/invalid', '入力の定義がオブジェクトではありません', path)
  }
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  if (!isScopeName(id)) {
    throw new DocumentProblem('input/id', `入力の id が式で使える名前ではありません: ${String(input.id)}`, path)
  }
  const type = input.type ?? 'range'
  if (!['range', 'number', 'select', 'toggle'].includes(type)) {
    throw new DocumentProblem('input/type', `未対応の入力種別です: ${String(type)}`, path)
  }
  const label = typeof input.label === 'string' ? input.label : id
  const format = typeof input.format === 'string' ? input.format : undefined
  const unit = typeof input.unit === 'string' ? input.unit : undefined
  const currency = typeof input.currency === 'string' ? input.currency : undefined
  const shape = { format, unit, currency }

  if (type === 'select') {
    const options = Array.isArray(input.options) ? input.options : []
    if (options.length === 0) {
      throw new DocumentProblem('input/options', `選択式の入力に選択肢がありません: ${id}`, path)
    }
    const read = options.map((option, optionIndex) => {
      const value = finiteOr(option?.value, undefined)
      if (value === undefined) {
        throw new DocumentProblem('input/optionValue', `選択肢 ${optionIndex} の値が数値ではありません: ${id}`, `${path}.options[${optionIndex}]`)
      }
      return { value, label: typeof option?.label === 'string' ? option.label : String(value) }
    })
    const chosen = read.find(option => option.value === finiteOr(input.value, read[0].value)) ?? read[0]
    return { id, type, label, shape, options: read, value: chosen.value }
  }

  if (type === 'toggle') {
    if (typeof input.value !== 'boolean') {
      throw new DocumentProblem('input/toggle', `スイッチの初期値が真偽値ではありません: ${id}`, path)
    }
    return { id, type, label, shape, value: input.value ? 1 : 0, defaultValue: input.value }
  }

  const raw = finiteOr(input.value, NaN)
  if (!Number.isFinite(raw)) {
    throw new DocumentProblem('input/value', `入力の初期値が数値ではありません: ${id}`, path)
  }
  if (type === 'number') {
    const min = finiteOr(input.min, undefined)
    const max = finiteOr(input.max, undefined)
    let step = finiteOr(input.step, undefined)
    if (step !== undefined && step <= 0) step = undefined
    // A value outside its own declared range is a document bug, not a user one:
    // clamp so the first frame is still a valid state.
    let value = raw
    if (min !== undefined && value < min) value = min
    if (max !== undefined && value > max) value = max
    return { id, type, label, shape, min, max, step, value }
  }

  let min = finiteOr(input.min, 0)
  let max = finiteOr(input.max, undefined)
  if (max === undefined || max <= min) max = min + 100
  const step = finiteOr(input.step, (max - min) / 100)
  const safeStep = step > 0 ? step : (max - min) / 100
  let value = raw
  if (value < min) value = min
  if (value > max) value = max
  return { id, type, label, shape, min, max, step: safeStep, value }
}

/**
 * Read and normalise a whole document's inputs.
 * @param {unknown} raw - the `inputs` array of a document, if any.
 * @returns {object[]} the inputs, each with a stable id.
 */
export function readInputs(raw) {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) {
    throw new DocumentProblem('document/inputs', 'inputs は配列で指定します', 'inputs')
  }
  const seen = new Set()
  return raw.map((input, index) => {
    const read = readInput(input, index)
    if (seen.has(read.id)) {
      throw new DocumentProblem('input/duplicate', `入力の id が重複しています: ${read.id}`, `inputs[${index}]`)
    }
    seen.add(read.id)
    return read
  })
}

/**
 * Read `derived` declarations, which are `{expr, format?, unit?}` objects keyed
 * by the name an expression uses.
 * @param {unknown} raw - the `derived` map.
 * @returns {Map<string, object>} name to declaration, in source order.
 */
export function readDerived(raw) {
  if (raw === undefined) return new Map()
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new DocumentProblem('document/derived', 'derived はオブジェクトで指定します', 'derived')
  }
  const entries = new Map()
  for (const [name, spec] of Object.entries(raw)) {
    if (!isScopeName(name)) {
      throw new DocumentProblem('derived/name', `派生値の名前が式で使えません: ${name}`, `derived.${name}`)
    }
    if (typeof spec !== 'object' || spec === null || typeof spec.expr !== 'string') {
      throw new DocumentProblem('derived/spec', `派生値 ${name} に expr がありません`, `derived.${name}`)
    }
    // A compile error is reported per value, so the rest of the report renders.
    let problem
    let evaluator
    try {
      evaluator = compile(spec.expr)
    } catch (error) {
      problem = error instanceof ExpressionError ? error.message : String(error)
    }
    entries.set(name, {
      name,
      expression: spec.expr,
      evaluator,
      problem,
      shape: {
        format: typeof spec.format === 'string' ? spec.format : undefined,
        unit: typeof spec.unit === 'string' ? spec.unit : undefined,
        currency: typeof spec.currency === 'string' ? spec.currency : undefined,
      },
    })
  }
  return entries
}

/**
 * Evaluate every derived value for one state of the inputs.
 *
 * Names are resolved as they become computable, so declaration order does not
 * matter. A value that never becomes computable takes part in a cycle, and only
 * the values that actually depend on it are affected.
 * @param {Record<string, number>} scope - the input values by name.
 * @param {Map<string, object>} derived - declarations from {@link readDerived}.
 * @returns {{values: Record<string, number>, problems: Record<string, string>}} the resolved numbers and the failures.
 */
export function resolveValues(scope, derived) {
  const values = { ...scope }
  const problems = {}
  const pending = new Map(derived)
  let progressed = true
  while (pending.size > 0 && progressed) {
    progressed = false
    for (const [name, declaration] of [...pending]) {
      if (declaration.problem !== undefined) {
        problems[name] = declaration.problem
        pending.delete(name)
        progressed = true
        continue
      }
      const unknown = declaration.evaluator.names.filter((used) => !Object.hasOwn(values, used))
      // A name that is pending may still resolve this round; only give up once
      // the sweep stops making progress.
      if (unknown.some((used) => pending.has(used))) continue
      if (unknown.length > 0) {
        problems[name] = `定義されていない値です: ${unknown.join(', ')}`
        pending.delete(name)
        progressed = true
        continue
      }
      try {
        const value = declaration.evaluator.evaluate(values)
        values[name] = value
        if (!Number.isFinite(value)) {
          // Keep the non-finite number so a dependent value also fails visibly
          // rather than silently reading 0.
          problems[name] = '算出結果が数値になりません（ゼロ除算などの可能性）'
        }
      } catch (error) {
        problems[name] = error instanceof ExpressionError ? error.message : String(error)
      }
      pending.delete(name)
      progressed = true
    }
  }
  for (const name of pending.keys()) {
    problems[name] = '式が循環しています'
  }
  return { values, problems }
}

/**
 * Evaluate one element-level expression (a KPI, chart series, table cell) in the
 * resolved scope, optionally binding the row's `x` value.
 * @param {string} source - the expression.
 * @param {Record<string, number>} values - resolved inputs and derived values.
 * @param {number} [x] - the position value of a table row or chart category.
 * @returns {{value: number|undefined, problem: string|undefined}} the outcome.
 */
export function evaluateAt(source, values, x) {
  try {
    const evaluator = compile(source)
    const scope = x === undefined ? values : { ...values, x }
    const value = evaluator.evaluate(scope)
    if (!Number.isFinite(value)) return { value: undefined, problem: '算出結果が数値になりません（ゼロ除算などの可能性）' }
    return { value, problem: undefined }
  } catch (error) {
    return { value: undefined, problem: error instanceof ExpressionError ? error.message : String(error) }
  }
}
