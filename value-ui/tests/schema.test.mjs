/**
 * Document validation: what is accepted, and what is refused with a message a
 * report author can act on.
 *
 * A refusal is a feature here. The renderer's whole safety argument is that
 * nothing reaches a component until it has passed this gate.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validate, REPORT_SCHEMA, readReportDocument, compileSchema } from '../src/lib/schema.js'
import { DocumentProblem } from '../src/lib/model.js'

/** A minimal valid document, so each test can vary one thing. */
function document(overrides = {}) {
  return {
    title: 'テスト',
    inputs: [{ id: 'servers', label: '台数', type: 'range', value: 5, min: 1, max: 20 }],
    elements: [{ type: 'kpi', label: '合計', expr: 'servers * 100' }],
    ...overrides,
  }
}

/** The first error for a document, or undefined. */
function errorOf(candidate) {
  return validate(candidate, REPORT_SCHEMA)
}

test('a minimal document validates', () => {
  assert.equal(errorOf(document()), undefined)
})

test('an unknown element type is refused by the union', () => {
  const error = errorOf(document({ elements: [{ type: 'iframe', src: 'https://example.com' }] }))
  assert.ok(typeof error === 'string')
})

test('an unknown top-level key is refused, so a typo cannot pass silently', () => {
  assert.match(errorOf(document({ extra: 1 })), /未定義の項目です/)
})

test('a malformed expression is refused before it reaches the engine', () => {
  // `<` is not in the expression alphabet: a document cannot smuggle syntax in.
  const error = errorOf(document({ elements: [{ type: 'kpi', label: 'x', expr: 'servers < 3' }] }))
  assert.match(error, /形式が一致しません/)
})

test('bounds on inputs are enforced by the schema', () => {
  assert.match(errorOf(document({ inputs: [] })), /1 件以上/)
  assert.match(errorOf(document({ inputs: [{ id: '1bad', label: 'x' }] })), /形式が一致しません/)
})

test('a ref into $defs resolves', () => {
  // The element union is built from $refs; a broken ref must not validate.
  const broken = { ...REPORT_SCHEMA, $defs: { ...REPORT_SCHEMA.$defs, kpi: { type: 'object', required: ['missing'] } } }
  assert.match(validate(document(), broken), /missing: 必須です/)
})

test('an unimplemented schema keyword fails loudly at compile time', () => {
  assert.throws(() => compileSchema({ type: 'object', dependencies: {} }), /not supported/)
})

test('a read document carries its inputs, derived values and elements', () => {
  const read = readReportDocument(document({
    derived: { yearly: { expr: 'servers * 1200', format: 'currency' } },
    elements: [
      { type: 'kpi', label: '年間', expr: 'yearly', format: 'currency', emphasis: 'primary' },
      { type: 'chart', kind: 'line', categories: ['1年', '2年'], series: [{ name: '費用', expr: 'yearly * x' }] },
      { type: 'note', text: '仮定を含む', tone: 'assumption' },
    ],
  }))
  assert.equal(read.inputs.length, 1)
  assert.equal(read.inputs[0].id, 'servers')
  assert.equal(read.inputs[0].value, 5)
  assert.equal(read.derived.get('yearly').shape.format, 'currency')
  assert.equal(read.elements.map(element => element.kind).join(','), 'kpi,chart,note')
  assert.equal(read.elements[0].emphasis, 'primary')
})

test('an input outside its own range is clamped rather than rejected', () => {
  // A document bug should not blank the report: the first frame still renders.
  const read = readReportDocument(document({
    inputs: [{ id: 'n', label: 'n', type: 'range', value: 999, min: 0, max: 10 }],
  }))
  assert.equal(read.inputs[0].value, 10)
})

test('a slider with an inverted range gets usable bounds', () => {
  const read = readReportDocument(document({
    inputs: [{ id: 'n', label: 'n', type: 'range', value: 5, min: 10, max: 0 }],
  }))
  assert.ok(read.inputs[0].max > read.inputs[0].min)
  assert.ok(read.inputs[0].step > 0)
})

test('a toggle resolves to a number so one scope type covers every control', () => {
  const read = readReportDocument(document({
    inputs: [{ id: 'tax', label: '税込', type: 'toggle', value: true }],
  }))
  assert.equal(read.inputs[0].value, 1)
})

test('a select takes the value, not the label, and falls back to the first option', () => {
  const read = readReportDocument(document({
    inputs: [{
      id: 'plan', label: 'プラン', type: 'select', value: 999,
      options: [{ value: 100, label: 'A' }, { value: 200, label: 'B' }],
    }],
  }))
  assert.equal(read.inputs[0].value, 100)
})

test('a duplicate input id is refused, because a scope cannot hold it twice', () => {
  assert.throws(() => readReportDocument(document({
    inputs: [
      { id: 'n', label: 'a', type: 'range', value: 1, min: 0, max: 2 },
      { id: 'n', label: 'b', type: 'range', value: 1, min: 0, max: 2 },
    ],
  })), DocumentProblem)
})

test('an edge to a node that does not exist is refused', () => {
  assert.throws(() => readReportDocument(document({
    elements: [{
      type: 'diagram',
      nodes: [{ id: 'a', label: 'A' }],
      edges: [{ from: 'a', to: 'missing' }],
    }],
  })), /接続先が見つかりません/)
})

test('a table is its columns; an extra row expression is refused rather than ignored', () => {
  // A required field that no renderer reads is a trap: the demo document carried
  // `expr: "x + 1"`, which looked like it made the rows 1-based and did nothing.
  // A table now takes only categories and columns, and a stray expression is a
  // document error the author can see.
  const read = readReportDocument(document({
    elements: [{
      type: 'table',
      categories: ['0年目', '1年目'],
      columns: [{ name: '合計', expr: 'servers * x' }],
    }],
  }))
  assert.equal(read.elements[0].kind, 'table')
  assert.deepEqual(read.elements[0].categories, ['0年目', '1年目'])
  assert.throws(() => readReportDocument(document({
    elements: [{
      type: 'table',
      expr: 'x + 1',
      columns: [{ name: '合計', expr: 'servers * x' }],
    }],
  })), /未定義の項目です/)
})

test('a pie chart with two series is refused', () => {
  assert.throws(() => readReportDocument(document({
    elements: [{
      type: 'chart', kind: 'pie', categories: ['a'],
      series: [{ name: 'x', expr: '1' }, { name: 'y', expr: '2' }],
    }],
  })), /円グラフ/)
})
