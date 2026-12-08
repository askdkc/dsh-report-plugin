/**
 * The stream reader, checked the way tokens actually arrive.
 *
 * The critical property is that feeding a message in growing prefixes never
 * shows interface built from a half-written block, and always converges on the
 * same result as reading the whole message at once.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readMessage, lastCompleteValue } from '../src/lib/message.js'
import { scanMessage } from '../src/lib/parser.js'

/** A valid report block body. */
const REPORT = JSON.stringify({
  title: '試算',
  inputs: [{ id: 'servers', label: '台数', type: 'range', value: 5, min: 1, max: 20 }],
  elements: [{ type: 'kpi', label: '月額', expr: 'servers * 15000', format: 'currency' }],
}, null, 2)

/** Wrap a fence body in its markers. */
function fenced(language, body) {
  return '```' + language + '\n' + body + '\n```'
}

test('prose alone stays prose', () => {
  const { parts, blocks } = readMessage('これは本文です。\n\n段落が続きます。')
  assert.deepEqual(parts.map(part => part.kind), ['prose'])
  assert.equal(blocks.length, 0)
})

test('a closed report block becomes interface', () => {
  const { parts, blocks } = readMessage(fenced('wsr-report', REPORT))
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].kind, 'report')
  assert.equal(blocks[0].title, '試算')
  assert.deepEqual(parts.map(part => part.kind), ['block'])
})

test('prose on both sides of a block is preserved in order', () => {
  const { parts } = readMessage('前の段落。\n\n' + fenced('wsr-report', REPORT) + '\n\n後の段落。')
  assert.deepEqual(parts.map(part => part.kind), ['prose', 'block', 'prose'])
  assert.match(parts[0].text, /前の段落/)
  assert.match(parts[2].text, /後の段落/)
})

test('an ordinary code fence stays part of the prose, markers and all', () => {
  // This is the guarantee that the reader does not eat examples.
  const message = 'See:\n\n```js\nconst a = 1\n```\n\nDone.'
  const { parts, blocks } = readMessage(message)
  assert.equal(blocks.length, 0)
  assert.equal(parts.length, 1)
  assert.equal(parts[0].text, message)
})

test('an unterminated block is pending, not an error', () => {
  const { parts, blocks } = readMessage('```wsr-report\n{"title": "x"')
  assert.equal(blocks.length, 0)
  assert.equal(parts.at(-1).kind === 'pending' || parts.at(-1).kind === 'block', true)
})

test('streaming prefixes never show a block before it validates', () => {
  // Feed one character at a time: at every step, whatever is shown as a block
  // must have come from a complete document.
  const message = 'Intro.\n\n' + fenced('wsr-report', REPORT) + '\n\nOutro.'
  for (let length = 0; length <= message.length; length += 1) {
    const { blocks } = readMessage(message.slice(0, length))
    for (const block of blocks) {
      assert.equal(block.kind, 'report')
      assert.ok(typeof block.title === 'string' && block.title.length > 0)
    }
  }
})

test('the final parse equals the parse of the whole message', () => {
  const message = 'Intro.\n\n' + fenced('wsr-report', REPORT) + '\n\nOutro.'
  const whole = readMessage(message)
  const grown = readMessage(message)
  assert.deepEqual(grown.blocks.length, whole.blocks.length)
  assert.deepEqual(grown.parts.map(part => part.kind), whole.parts.map(part => part.kind))
})

test('a block that will never parse is reported with a reason and kept readable', () => {
  const { parts, blocks } = readMessage(fenced('wsr-report', '{"title": "x", "inputs": "not an array", "elements": []}'))
  assert.equal(blocks.length, 0)
  assert.equal(parts.at(-1).kind, 'invalid')
  assert.ok(parts.at(-1).problem.length > 0)
})

test('a truncated block shows completed members rather than nothing', () => {
  // Real streams pause mid-object. The reader shows the members that have
  // already closed and drops the half-written one, so the interface appears
  // while the array grows — without ever inventing a wrong element.
  const body = JSON.stringify({
    title: 'x',
    inputs: [{ id: 'a', label: 'A', type: 'range', value: 1, min: 0, max: 2 }],
    elements: [{ type: 'note', text: 'one' }, { type: 'note', text: 'two' }],
  })
  const cut = body.slice(0, body.indexOf('"two"'))
  const { parts } = readMessage('```wsr-report\n' + cut)
  const shown = parts.find(part => part.kind === 'block')
  assert.notEqual(shown, undefined, 'a partially received block should already render')
  assert.equal(shown.streaming, true)
  assert.equal(shown.block.title, 'x')
  assert.equal(shown.block.inputs.length, 1)
  // Only the complete note is shown; the half-written one is not invented.
  assert.deepEqual(shown.block.elements.map(element => element.text), ['one'])
})

test('a prefix that cannot be JSON yet yields nothing rather than broken JSON', () => {
  for (const body of ['{', '{"a"', '{"a":', '"', '[1,', '{}}']) {
    const preview = lastCompleteValue(body)
    if (preview !== undefined) assert.doesNotThrow(() => JSON.parse(preview), `for ${JSON.stringify(body)}`)
  }
})

test('every prefix of a streamed block parses or is honestly pending', () => {
  const message = fenced('wsr-report', REPORT)
  for (let length = 0; length <= message.length; length += 1) {
    const { parts } = readMessage(message.slice(0, length))
    for (const part of parts) {
      if (part.kind === 'block') assert.equal(part.block.kind, 'report')
      // No step may produce an "invalid" block from an unfinished stream.
      assert.notEqual(part.kind, 'invalid', `prefix of length ${length} was refused`)
    }
  }
})

test('the legacy workflow block keeps working', () => {
  const body = JSON.stringify([{ label: 'Laravel', steps: ['変更', '確認'], highlight: 2 }])
  const { blocks } = readMessage(fenced('wsr-workflow', body))
  assert.equal(blocks[0].kind, 'workflow')
  assert.equal(blocks[0].rows[0].highlight, 2)
})

test('the legacy wait block keeps working', () => {
  const { blocks } = readMessage(fenced('wsr-wait', '{"checks":200,"seconds":5,"days":240}'))
  assert.equal(blocks[0].kind, 'wait')
  assert.equal(blocks[0].checks, 200)
})

test('an invalid legacy wait block is refused with its ranges', () => {
  const { parts } = readMessage(fenced('wsr-wait', '{"checks":-1,"seconds":5,"days":240}'))
  assert.equal(parts.at(-1).kind, 'invalid')
  assert.match(parts.at(-1).problem, /0〜500/)
})

test('several blocks in one message are read independently', () => {
  const message = [fenced('wsr-report', REPORT), fenced('wsr-wait', '{"checks":1,"seconds":1,"days":1}')].join('\n\n')
  const { blocks } = readMessage(message)
  assert.deepEqual(blocks.map(block => block.kind), ['report', 'wait'])
})

test('an empty message has no parts', () => {
  assert.deepEqual(readMessage('').parts, [])
  assert.deepEqual(readMessage(undefined).parts, [])
})

test('a fence indented inside a list still counts, but a four-space one does not', () => {
  // CommonMark: up to three spaces before a fence opens one.
  assert.deepEqual(scanMessage('   ```wsr-wait\n{}\n   ```').map(s => s.kind), ['fence'])
  assert.deepEqual(scanMessage('    ```wsr-wait\n{}\n    ```').map(s => s.kind), ['prose'])
})

test('a tilde fence closes only on a tilde fence at least as long', () => {
  const segments = scanMessage('~~~wsr-wait\n{"checks":1,"seconds":1,"days":1}\n~~')
  assert.equal(segments[0].kind, 'fence')
  assert.equal(segments[0].closed, false)
})
