/**
 * Dependency resolution: derived values in any order, and what happens when a
 * document is wrong.
 *
 * The cases that matter are the ones a model actually produces: a derived value
 * that refers to one declared later, a typo, a cycle, and a division that lands
 * on a non-finite number.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readDerived, resolveValues, evaluateAt, isScopeName } from '../src/lib/model.js'

/** Resolve one derived map against a plain scope. */
function resolve(scope, derived) {
  return resolveValues(scope, readDerived(derived))
}

test('a derived value computes from an input', () => {
  const { values, problems } = resolve({ servers: 5 }, { monthly: { expr: 'servers * 15000' } })
  assert.equal(values.monthly, 75_000)
  assert.deepEqual(problems, {})
})

test('declaration order does not matter', () => {
  // `yearly` is declared first but reads `monthly`, which comes later.
  const { values, problems } = resolve({ servers: 5 }, {
    yearly: { expr: 'monthly * 12' },
    monthly: { expr: 'servers * 15000' },
  })
  assert.equal(values.monthly, 75_000)
  assert.equal(values.yearly, 900_000)
  assert.deepEqual(problems, {})
})

test('a chain of derived values resolves through several levels', () => {
  const { values } = resolve({ base: 100 }, {
    a: { expr: 'base * 2' },
    b: { expr: 'a + 10' },
    c: { expr: 'b * b' },
  })
  assert.equal(values.a, 200)
  assert.equal(values.b, 210)
  assert.equal(values.c, 44_100)
})

test('an unknown name is reported against the value that read it', () => {
  const { values, problems } = resolve({ servers: 5 }, {
    good: { expr: 'servers * 2' },
    bad: { expr: 'servers * missing' },
  })
  // The good value still computes: one broken value must not blank the report.
  assert.equal(values.good, 10)
  assert.match(problems.bad, /定義されていない値です: missing/)
})

test('a cycle is reported instead of hanging', () => {
  const { problems } = resolve({}, { a: { expr: 'b + 1' }, b: { expr: 'a + 1' } })
  assert.match(problems.a, /循環/)
  assert.match(problems.b, /循環/)
})

test('a cycle does not poison a value that does not depend on it', () => {
  const { values, problems } = resolve({ x: 1 }, {
    a: { expr: 'b' },
    b: { expr: 'a' },
    independent: { expr: 'x * 3' },
  })
  assert.equal(values.independent, 3)
  assert.match(problems.a, /循環/)
})

test('a syntax error is reported and the remaining values still compute', () => {
  const { values, problems } = resolve({ x: 2 }, {
    broken: { expr: 'x +' },
    fine: { expr: 'x * 2' },
  })
  assert.equal(values.fine, 4)
  assert.ok(typeof problems.broken === 'string')
})

test('a division by zero is reported rather than shown as zero', () => {
  const { problems, values } = resolve({ a: 1 }, { ratio: { expr: 'a / 0' } })
  assert.match(problems.ratio, /数値になりません/)
  // The raw value stays non-finite so a dependent value fails visibly too.
  assert.equal(values.ratio, Infinity)
})

test('a value reading a non-finite value is itself reported', () => {
  const { problems } = resolve({ a: 1 }, {
    bad: { expr: 'a / 0' },
    dependent: { expr: 'bad * 2' },
  })
  assert.match(problems.dependent, /数値になりません/)
})

test('a table cell binds the row position to x', () => {
  const { values } = resolve({ monthly: 1000 }, {})
  assert.equal(evaluateAt('monthly * x', values, 3).value, 3000)
  assert.equal(evaluateAt('monthly * x', values, 0).value, 0)
})

test('x is not available where it was never bound', () => {
  const { values } = resolve({}, {})
  assert.match(evaluateAt('x * 2', values).problem, /定義されていない値です/)
})

test('an element problem is returned, not thrown, so one element can fail alone', () => {
  const { values } = resolve({ a: 1 }, {})
  assert.equal(evaluateAt('a +', values).value, undefined)
  assert.ok(typeof evaluateAt('a +', values).problem === 'string')
})

test('scope names refuse prototype keys', () => {
  assert.equal(isScopeName('servers'), true)
  assert.equal(isScopeName('__proto__'), false)
  assert.equal(isScopeName('constructor'), false)
  assert.equal(isScopeName('1abc'), false)
})

test('a derived value named __proto__ cannot corrupt the scope', () => {
  // A document reaches this code through JSON.parse, which keeps `__proto__` an
  // own key — that is the path that could reach the prototype chain.
  const parsed = JSON.parse('{"__proto__":{"expr":"1"},"ok":{"expr":"x"}}')
  assert.throws(() => readDerived(parsed), /式で使えません/)
  // Resolving an ordinary document leaves an ordinary object behind.
  const { values } = resolve({ x: 1 }, { a: { expr: '1' } })
  assert.equal(Object.getPrototypeOf(values), Object.prototype)
})
