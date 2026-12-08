/**
 * The examples a reader is told to paste, read exactly as the app reads them.
 *
 * An example that no longer validates is worse than no example: the reader
 * copies it, the screen says the block is broken, and the failure looks like
 * their mistake. These checks run every shipped example through the same
 * reader the page uses, so a schema change that outruns the examples fails
 * here first.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readMessage } from '../src/lib/message.js'
import { resolveValues, evaluateAt } from '../src/lib/model.js'

/** One example file from the repository root, read as the page reads it. */
function read(name) {
  const markdown = readFileSync(new URL(`../../examples/${name}.md`, import.meta.url), 'utf8')
  return { markdown, ...readMessage(markdown) }
}

/** The element titled `title` in a report. */
function elementOf(report, title) {
  const found = report.elements.find(element => element.title === title)
  assert.notEqual(found, undefined, `no element titled ${title}`)
  return found
}

/** The scope a report starts in: every input at its declared value. */
function scopeOf(report) {
  const state = {}
  for (const input of report.inputs) state[input.id] = input.value
  return resolveValues(state, report.derived)
}

test('the pasteable example validates block by block', () => {
  const { parts, blocks } = read('report')
  const broken = parts.filter(part => part.kind === 'invalid' || part.kind === 'pending')
  assert.deepEqual(broken.map(part => part.problem ?? part.language), [])
  assert.deepEqual(blocks.map(block => block.kind), ['report', 'wait', 'workflow'])
})

test('the pasteable example keeps its prose around the blocks', () => {
  const { parts } = read('report')
  const prose = parts.filter(part => part.kind === 'prose').map(part => part.text)
  assert.ok(prose.some(text => text.includes('# レポートの読み込み例')))
  assert.ok(prose.some(text => text.includes('## 古いブロック')))
})

test('the pasteable report computes the numbers it claims', () => {
  const { blocks } = read('report')
  const report = blocks[0]
  const { values, problems } = scopeOf(report)
  assert.deepEqual(problems, {})
  // 120 checks × 4 seconds = 480 seconds = 8 minutes a day.
  assert.equal(values.dailyMinutes, 8)
  // 8 minutes × 200 days = 1600 minutes ≈ 26.67 hours a year.
  assert.ok(Math.abs(values.yearlyHours - 1600 / 60) < 1e-9)
})

test('the pasteable report starts its chart and table where its labels say', () => {
  const { blocks } = read('report')
  const report = blocks[0]
  const { values } = scopeOf(report)
  const chart = elementOf(report, '累計の待ち時間')
  // The first category is "1年": one year of waiting, not zero.
  assert.equal(evaluateAt(chart.series[0].expression, values, 0).value, values.yearlyHours)
  const table = elementOf(report, '確認回数ごとの年間待ち時間')
  const cell = row => evaluateAt(table.columns[0].expression, values, row).value
  // "60 回" is 60 checks a day, "120 回" is twice that.
  assert.ok(Math.abs(cell(1) / cell(0) - 2) < 1e-9)
  assert.ok(Math.abs(cell(2) / cell(0) - 3) < 1e-9)
})

test('the older example still validates', () => {
  const { parts, blocks } = read('feedback-loop')
  assert.deepEqual(parts.filter(part => part.kind === 'invalid' || part.kind === 'pending').map(part => part.problem), [])
  assert.deepEqual(blocks.map(block => block.kind), ['workflow', 'wait'])
})
