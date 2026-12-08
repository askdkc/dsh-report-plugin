/**
 * The expression engine, on the cases a report actually produces.
 *
 * The engine runs model-written text, so the tests that matter are the ones
 * that keep it from becoming a JavaScript evaluator: unknown names, unknown
 * functions, and anything that is not arithmetic.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, ExpressionError } from '../src/lib/expression.js'

/** Evaluate one expression against a scope and return the number. */
function valueOf(source, scope = {}) {
  return compile(source).evaluate(scope)
}

test('arithmetic follows operator precedence', () => {
  assert.equal(valueOf('1 + 2 * 3'), 7)
  assert.equal(valueOf('(1 + 2) * 3'), 9)
  assert.equal(valueOf('10 - 2 - 3'), 5)
  assert.equal(valueOf('8 / 2 / 2'), 2)
  assert.equal(valueOf('7 % 3'), 1)
})

test('a power binds tighter than a sign and associates to the right', () => {
  // -2^2 is -(2^2), and 2^3^2 is 2^(3^2): the usual arithmetic reading.
  assert.equal(valueOf('-2^2'), -4)
  assert.equal(valueOf('2^3^2'), 512)
  assert.equal(valueOf('2^-1'), 0.5)
})

test('names read the supplied scope', () => {
  assert.equal(valueOf('servers * price', { servers: 5, price: 15000 }), 75000)
  assert.equal(valueOf('servers', { servers: 3 }), 3)
})

test('functions are limited to the whitelist', () => {
  assert.equal(valueOf('round(2.4)'), 2)
  assert.equal(valueOf('round(2.44, 1)'), 2.4)
  assert.equal(valueOf('min(3, 1, 2)'), 1)
  assert.equal(valueOf('max(3, 1, 2)'), 3)
  assert.equal(valueOf('abs(-4)'), 4)
  assert.equal(valueOf('sqrt(9)'), 3)
})

test('an unknown name is an expression error, not an undefined read', () => {
  assert.throws(() => valueOf('servers', {}), ExpressionError)
  assert.throws(() => valueOf('servers', {}), /定義されていない値です/)
})

test('JavaScript is not reachable from an expression', () => {
  // Each of these would evaluate something outside arithmetic if the engine
  // were `new Function`. None may compile to a callable or a host object: each
  // either fails to compile or fails when it reads an absent scope name.
  const hostile = [
    'constructor',
    '__proto__',
    'prototype',
    'alert(1)',
    'eval("1")',
    'window.location',
    'a[0]',
    '`template`',
    '1; 2',
    'this.value',
    'a?.b',
    'a = 1',
    'globalThis',
  ]
  for (const source of hostile) {
    let outcome
    try {
      outcome = compile(source).evaluate({})
    } catch (error) {
      assert.ok(error instanceof ExpressionError, `${source} must fail as an expression error`)
      continue
    }
    assert.fail(`${source} evaluated to ${String(outcome)} instead of failing`)
  }
})

test('a bare identifier that names no scope value fails at evaluation, not silently', () => {
  assert.throws(() => compile('globalThis').evaluate({}), /定義されていない値です/)
  assert.throws(() => compile('constructor').evaluate({}), /使えない名前です/)
})

test('division by zero stays visible instead of becoming zero', () => {
  assert.equal(valueOf('1 / 0'), Infinity)
  assert.ok(Number.isNaN(valueOf('0 / 0')))
})

test('a compiled expression reports the names it reads', () => {
  assert.deepEqual(compile('servers * price + tax').names.sort(), ['price', 'servers', 'tax'])
})

test('compiling the same source twice reuses the parse', () => {
  assert.equal(compile('a + 1'), compile('a + 1'))
})

test('an unbalanced expression names the problem', () => {
  assert.throws(() => compile('(1 + 2'), /括弧が閉じていません/)
  assert.throws(() => compile('1 +'), ExpressionError)
  assert.throws(() => compile(''), /式が空です/)
})
