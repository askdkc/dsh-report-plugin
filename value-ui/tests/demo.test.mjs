/**
 * The bundled demo document, checked as a document.
 *
 * The demo is what a reader sees first, so its numbers are part of the product,
 * not just the sample data: a swapped chart series or a table counting from the
 * wrong year is a wrong answer presented confidently. These checks recompute the
 * element values from the document's own expressions and compare them with
 * arithmetic worked out independently here.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readReportDocument } from '../src/lib/schema.js'
import { resolveValues, evaluateAt } from '../src/lib/model.js'

/** The demo document, read exactly as the app reads it. */
function demo() {
  const data = JSON.parse(readFileSync(new URL('../src/lib/demo-report.json', import.meta.url), 'utf8'))
  return readReportDocument(data)
}

/** The scope the app starts in: every input at its declared value. */
function scopeOf(report) {
  const state = {}
  for (const input of report.inputs) state[input.id] = input.value
  return resolveValues(state, report.derived)
}

/** One element by the title or label a reader would look for. */
function elementOf(report, label) {
  const found = report.elements.find(element => (element.title ?? element.label) === label)
  assert.notEqual(found, undefined, `the demo has no element titled ${label}`)
  return found
}

test('the demo derives its monthly and cumulative costs from its own inputs', () => {
  const report = demo()
  const { values, problems } = scopeOf(report)
  assert.deepEqual(problems, {})
  // 5 servers × ¥15,000 = ¥75,000; 40% off leaves ¥45,000.
  assert.equal(values.currentMonthly, 75_000)
  assert.equal(values.optimizedMonthly, 45_000)
  // Five years of saving ¥30,000 a month.
  assert.equal(values.annualSaving, 360_000)
  assert.equal(values.totalSaving, 1_800_000)
  assert.equal(values.currentTotal, 4_500_000)
})

test('the cumulative chart counts from zero years for both plans', () => {
  const report = demo()
  const { values } = scopeOf(report)
  const chart = elementOf(report, '累積運用費用の推移')
  const series = chart.series.map(entry => chart.categories.map((_, position) => (
    evaluateAt(entry.expression, values, position).value
  )))
  // The first category is "0年目": nothing has accrued yet in either plan.
  assert.deepEqual(series.map(row => row[0]), [0, 0])
  // Year 5 is five years of each plan's monthly cost.
  assert.equal(series[0][5], 4_500_000)
  assert.equal(series[1][5], 2_700_000)
})

test('the comparison bar chart puts each plan on its own category', () => {
  const report = demo()
  const { values } = scopeOf(report)
  const chart = elementOf(report, '年間費用の比較')
  assert.deepEqual(chart.categories, ['現行構成', '最適化後'])
  // One series, one value per category: category 0 is the current plan.
  const bars = chart.categories.map((_, position) => (
    evaluateAt(chart.series[0].expression, values, position).value
  ))
  assert.deepEqual(bars, [900_000, 540_000])
})

test('the year table starts at the year its first row names', () => {
  const report = demo()
  const { values } = scopeOf(report)
  const table = elementOf(report, '年度ごとの費用')
  assert.deepEqual(table.categories, ['1年目', '2年目', '3年目', '4年目', '5年目'])
  const column = name => table.columns.find(entry => entry.name === name)
  const cell = (name, row) => evaluateAt(column(name).expression, values, row).value
  // "1年目" is one year of cost, not zero.
  assert.equal(cell('現行構成', 0), 900_000)
  assert.equal(cell('最適化後', 0), 540_000)
  assert.equal(cell('削減額', 0), 360_000)
  assert.equal(cell('現行構成', 4), 4_500_000)
  assert.equal(cell('最適化後', 4), 2_700_000)
})
