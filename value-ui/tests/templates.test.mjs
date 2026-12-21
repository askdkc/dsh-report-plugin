import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readReportDocument } from '../src/lib/schema.js'

const chart = { template: 'bar', title: 'Size', labels: ['A','B'], series: [{ name: 'Bytes', values: [0.05, null] }], unit: ' B' }
test('chart templates keep measured decimals, zero and gaps in source order', () => {
  for (const template of ['bar', 'line']) {
    const report = readReportDocument({ ...chart, template, labels: ['A','B','C'], series: [{name:'Bytes', values:[0.05,null,0]}] })
    assert.deepEqual(report.elements[0].series[0].values, [0.05,null,0])
  }
})
test('malformed data is refused before rendering', () => {
  for (const patch of [{template:'unknown'}, {labels:['A']}, {series:[{name:'Bytes',values:[1,Infinity]}]}, {sources:[{label:'bad',url:'javascript:alert(1)'}]}]) {
    assert.throws(() => readReportDocument({...chart,...patch}))
  }
})

test('the packaged research example supplies all five templates and their citations', async () => {
  const { readFileSync } = await import('node:fs')
  const { readMessage } = await import('../src/lib/message.js')
  const markdown = readFileSync(new URL('../../examples/base-encoding.md', import.meta.url), 'utf8')
  const { blocks, parts } = readMessage(markdown)
  assert.equal(parts.some(part => part.kind === 'invalid'), false)
  assert.deepEqual(blocks.map(block => block.elements[0].kind), ['chart','chart','kpi','sequence','code'])
  assert.equal(blocks.every(block => block.sources.length > 0), true)
  const scale = blocks[2]
  const { resolveValues, evaluateAt } = await import('../src/lib/model.js')
  assert.equal(evaluateAt(scale.elements[0].expression, resolveValues({quantity:4, rate:2},scale.derived).values).value, 8)
})

test('a scroll story fixes the scale across steps and rejects mismatched observations', () => {
  const data = { template: 'story', title: 'Encoded size', unit: 'chars', labels: ['Hex','Base64'],
    steps: [{label:'3 bytes',detail:'First group',values:[6,4]}, {label:'4 bytes',detail:'Next group',values:[8,8]}] }
  const { elements: [story] } = readReportDocument(data)
  assert.equal(story.maximum, 8)
  assert.deepEqual(story.steps[0].values,[6,4])
  for (const values of [[8],[-1,8],[null,8]]) assert.throws(() => readReportDocument({...data,steps:[data.steps[0],{...data.steps[1],values}]}))
})

test('the packaged scroll story pairs every output character with a counted cell', async () => {
  const { readFileSync } = await import('node:fs')
  const example = readFileSync(new URL('../../examples/encoding-story.md', import.meta.url),'utf8')
  const data = JSON.parse(example.match(/```wsr-report\n([^]*?)\n```/)[1])
  const story = readReportDocument(data).elements[0]
  assert.deepEqual(story.steps[2].symbols,['666F6F62','Zm9vYg=='])
  data.steps[2].values[0] = 7
  assert.throws(() => readReportDocument(data), /symbol strip/)
})
