/**
 * A restricted arithmetic expression engine.
 *
 * The LLM writes expressions, never JavaScript: a document cannot reach the
 * DOM, the network, `Function`, or a prototype. The grammar is numbers,
 * identifiers from the supplied scope, `+ - * / % ^`, parentheses, unary minus
 * and a fixed function whitelist. Anything else is a compile error the report
 * shows as a document problem rather than executing.
 */

/** Functions an expression may call, with their arity. */
const FUNCTIONS = {
  abs: [1, 1],
  ceil: [1, 1],
  floor: [1, 1],
  round: [1, 2],
  sqrt: [1, 1],
  pow: [2, 2],
  min: [1, 16],
  max: [1, 16],
}

/**
 * Identifiers that read the JavaScript prototype chain rather than a report
 * value. The scope is an ordinary object, so these must fail at compile time
 * even though they look like names.
 */
const RESERVED_NAMES = new Set(['__proto__', 'constructor', 'prototype'])

/** A compile or evaluation problem in a document expression. */
export class ExpressionError extends Error {
  /**
   * @param {string} message - what is wrong, phrased for a report author.
   * @param {number} [position] - character offset in the source, when known.
   */
  constructor(message, position) {
    super(message)
    this.name = 'ExpressionError'
    this.position = position
  }
}

/** Split an expression into numbers, identifiers, operators and parentheses. */
function tokenize(source) {
  const tokens = []
  let index = 0
  while (index < source.length) {
    const char = source[index]
    if (/\s/u.test(char)) {
      index += 1
      continue
    }
    if (/[0-9]/u.test(char) || (char === '.' && /[0-9]/u.test(source[index + 1] ?? ''))) {
      const match = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/u.exec(source.slice(index))
      if (match === null) throw new ExpressionError(`数値として読めません: ${char}`, index)
      tokens.push({ kind: 'number', value: Number(match[0]), at: index })
      index += match[0].length
      continue
    }
    if (/[A-Za-z_]/u.test(char)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/u.exec(source.slice(index))
      tokens.push({ kind: 'name', value: match[0], at: index })
      index += match[0].length
      continue
    }
    if ('+-*/%^()'.includes(char)) {
      tokens.push({ kind: 'punct', value: char, at: index })
      index += 1
      continue
    }
    if (char === ',' || char === '.') {
      tokens.push({ kind: 'punct', value: char, at: index })
      index += 1
      continue
    }
    throw new ExpressionError(`使えない文字です: ${char}`, index)
  }
  return tokens
}

/** Binary operator precedence, higher binds tighter. */
const PRECEDENCE = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 }

/**
 * Parse tokens into a node tree.
 *
 * Recursive descent over the precedence table, so `^` stays right-associative
 * and unary minus binds looser than `^` (`-2^2` is `-4`).
 */
function parseTokens(tokens) {
  let position = 0

  /** The next token, or undefined at the end. */
  const peek = () => tokens[position]

  /** Consume the next token when it is the expected punctuation. */
  const accept = (value) => {
    const token = peek()
    if (token !== undefined && token.kind === 'punct' && token.value === value) {
      position += 1
      return true
    }
    return false
  }

  /** Parse one unary expression. */
  const unary = () => {
    const token = peek()
    if (token === undefined) throw new ExpressionError('式が途中で終わっています')
    if (token.kind === 'punct' && (token.value === '-' || token.value === '+')) {
      position += 1
      const operand = unary()
      return token.value === '-' ? { kind: 'negate', operand } : operand
    }
    return power()
  }

  /** Parse `base ^ exponent`, right-associatively. */
  const power = () => {
    const base = primary()
    if (accept('^')) return { kind: 'binary', operator: '^', left: base, right: unary() }
    return base
  }

  /** Parse one number, name, call or parenthesised expression. */
  const primary = () => {
    const token = peek()
    if (token === undefined) throw new ExpressionError('式が途中で終わっています')
    if (token.kind === 'number') {
      position += 1
      return { kind: 'number', value: token.value }
    }
    if (token.kind === 'name') {
      position += 1
      const name = token.value
      if (accept('(')) {
        if (!Object.hasOwn(FUNCTIONS, name)) {
          throw new ExpressionError(`使えない関数です: ${name}`, token.at)
        }
        const args = []
        if (!accept(')')) {
          args.push(expression())
          while (accept(',')) args.push(expression())
          if (!accept(')')) throw new ExpressionError(`引数の括弧が閉じていません: ${name}`, token.at)
        }
        const [minimum, maximum] = FUNCTIONS[name]
        if (args.length < minimum || args.length > maximum) {
          const wanted = minimum === maximum ? `${minimum}` : `${minimum}〜${maximum}`
          throw new ExpressionError(`${name} は引数を ${wanted} 個とります`, token.at)
        }
        return { kind: 'call', name, args }
      }
      if (RESERVED_NAMES.has(name)) {
        throw new ExpressionError(`使えない名前です: ${name}`, token.at)
      }
      return { kind: 'name', name, at: token.at }
    }
    if (token.kind === 'punct' && token.value === '(') {
      position += 1
      const inner = expression()
      if (!accept(')')) throw new ExpressionError('括弧が閉じていません', token.at)
      return inner
    }
    throw new ExpressionError(`式として読めない記号です: ${token.value}`, token.at)
  }

  /** Parse a binary expression at the given minimum precedence. */
  const binary = (minimum) => {
    let left = unary()
    for (;;) {
      const token = peek()
      if (token === undefined || token.kind !== 'punct') break
      const precedence = PRECEDENCE[token.value]
      if (precedence === undefined || precedence < minimum) break
      position += 1
      // `^` goes through the unary parser so `2^-1` and right associativity work.
      const right = token.value === '^' ? unary() : binary(precedence + 1)
      left = { kind: 'binary', operator: token.value, left, right }
    }
    return left
  }

  /** Parse a whole expression. */
  const expression = () => binary(1)

  const tree = expression()
  if (position !== tokens.length) {
    const token = tokens[position]
    throw new ExpressionError(`式の余りがあります: ${token.value}`, token.at)
  }
  return tree
}

/** Compile one expression once; the result is reused for every input change. */
const compiled = new Map()

/**
 * Compile an expression to a reusable evaluator.
 * @param {string} source - arithmetic expression written by the document.
 * @returns {{evaluate: (scope: object) => number, names: string[]}} the evaluator and the names it reads.
 */
export function compile(source) {
  if (typeof source !== 'string' || source.trim() === '') {
    throw new ExpressionError('式が空です')
  }
  const cached = compiled.get(source)
  if (cached !== undefined) return cached
  const tree = parseTokens(tokenize(source))
  const names = new Set()
  collectNames(tree, names)
  const evaluator = {
    names: [...names],
    evaluate: (scope) => evaluateNode(tree, scope),
  }
  compiled.set(source, evaluator)
  return evaluator
}

/** Record every identifier an expression reads, in source order. */
function collectNames(node, names) {
  if (node.kind === 'name') names.add(node.name)
  else if (node.kind === 'negate') collectNames(node.operand, names)
  else if (node.kind === 'binary') {
    collectNames(node.left, names)
    collectNames(node.right, names)
  } else if (node.kind === 'call') {
    for (const arg of node.args) collectNames(arg, names)
  }
}

/** Evaluate one node against a scope of names to numbers. */
function evaluateNode(node, scope) {
  switch (node.kind) {
    case 'number':
      return node.value
    case 'name': {
      if (!Object.hasOwn(scope, node.name)) {
        throw new ExpressionError(`定義されていない値です: ${node.name}`, node.at)
      }
      const value = scope[node.name]
      if (typeof value !== 'number') {
        throw new ExpressionError(`${node.name} は数値ではありません`, node.at)
      }
      return value
    }
    case 'negate':
      return -evaluateNode(node.operand, scope)
    case 'binary': {
      const left = evaluateNode(node.left, scope)
      const right = evaluateNode(node.right, scope)
      if (node.operator === '+') return left + right
      if (node.operator === '-') return left - right
      if (node.operator === '*') return left * right
      if (node.operator === '/') {
        // Division by zero stays visible as a non-finite number: the renderer
        // shows a dash and a note instead of silently printing 0.
        return right === 0 ? (left === 0 ? Number.NaN : (left > 0 ? Infinity : -Infinity)) : left / right
      }
      if (node.operator === '%') return right === 0 ? Number.NaN : left % right
      return left ** right
    }
    case 'call': {
      const args = node.args.map((arg) => evaluateNode(arg, scope))
      switch (node.name) {
        case 'abs': return Math.abs(args[0])
        case 'ceil': return Math.ceil(args[0])
        case 'floor': return Math.floor(args[0])
        case 'round': return args.length === 2 ? roundTo(args[0], args[1]) : Math.round(args[0])
        case 'sqrt': return Math.sqrt(args[0])
        case 'pow': return args[0] ** args[1]
        case 'min': return Math.min(...args)
        case 'max': return Math.max(...args)
        default: throw new ExpressionError(`使えない関数です: ${node.name}`)
      }
    }
    default:
      throw new ExpressionError(`読めない式です: ${node.kind}`)
  }
}

/** Round half away from zero at a fixed number of decimals. */
function roundTo(value, digits) {
  const places = Math.max(0, Math.min(12, Math.trunc(digits)))
  const factor = 10 ** places
  return Math.round((value + Number.EPSILON) * factor) / factor
}
