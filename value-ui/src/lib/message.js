/**
 * From a streamed message to the parts a screen renders.
 *
 * Boundaries are strict on purpose: a fence this renderer owns becomes a block
 * only after it validates, and anything else stays prose the host's Markdown
 * renderer already knows how to draw. A malformed report therefore degrades to
 * a readable code block with a short reason, never to a blank panel.
 *
 * The function is pure and cheap enough to re-run on every token: only closed
 * fences are parsed, and an open fence renders from its last complete line.
 */
import { scanMessage, blockKindOf } from './parser.js'
import { readReportDocument } from './schema.js'
import { DocumentProblem } from './model.js'

/** The most characters one block body may hold before it is refused. */
const MAX_BLOCK_CHARS = 400_000

/**
 * The parts of one message, in source order.
 *
 * @typedef {{kind: 'prose', text: string}} ProsePart
 * @typedef {{kind: 'block', block: object}} BlockPart - a validated block.
 * @typedef {{kind: 'pending', language: string, text: string}} PendingPart - a fence still streaming.
 * @typedef {{kind: 'invalid', language: string, text: string, problem: string}} InvalidPart - a fence that will not parse.
 */

/**
 * Read a message into renderable parts.
 * @param {string} markdown - the message as received so far.
 * @returns {{parts: Array<ProsePart|BlockPart|PendingPart|InvalidPart>, blocks: object[]}} the parts and the valid blocks alone.
 */
export function readMessage(markdown) {
  const parts = []
  const blocks = []
  for (const segment of scanMessage(markdown)) {
    if (segment.kind === 'prose') {
      if (segment.text.trim() !== '') parts.push({ kind: 'prose', text: segment.text })
      continue
    }
    const kind = blockKindOf(segment.language)
    if (kind === undefined) continue
    if (segment.body.length > MAX_BLOCK_CHARS) {
      parts.push({ kind: 'invalid', language: segment.language, text: segment.body, problem: 'ブロックが大きすぎます' })
      continue
    }
    if (!segment.closed) {
      // A block still arriving renders from the longest prefix that both parses
      // and validates, so the reader sees the interface build up instead of one
      // jump at the closing fence. Anything less stays a plain streaming frame.
      const preview = previewBlock(kind, segment.body)
      if (preview !== undefined) {
        parts.push({ kind: 'block', block: preview, streaming: true })
        continue
      }
      parts.push({ kind: 'pending', language: segment.language, text: segment.body })
      continue
    }
    const outcome = readBlock(kind, segment.body)
    if (outcome.block !== undefined) {
      parts.push({ kind: 'block', block: outcome.block })
      blocks.push(outcome.block)
    } else {
      parts.push({ kind: 'invalid', language: segment.language, text: segment.body, problem: outcome.problem })
    }
  }
  return { parts, blocks }
}

/**
 * The block a partially received fence already describes, if any.
 *
 * A stream rarely stops on a clean boundary: it stops inside the next element.
 * Dropping trailing members until the document validates shows the complete
 * elements that have arrived and nothing invented — the reader sees four of
 * five input rows rather than a broken fifth.
 *
 * @param {string} kind - `report`, `workflow` or `wait`.
 * @param {string} body - the unclosed fence body.
 * @returns {object|undefined} the block to preview, or undefined when there is nothing valid yet.
 */
function previewBlock(kind, body) {
  const prefix = lastCompleteValue(body)
  if (prefix === undefined) return undefined
  let value
  try {
    value = JSON.parse(prefix)
  } catch {
    return undefined
  }
  let candidate = value
  for (let attempt = 0; attempt <= MAX_PREVIEW_DROPS; attempt += 1) {
    const outcome = readBlock(kind, JSON.stringify(candidate))
    if (outcome.block !== undefined) return outcome.block
    const dropped = dropDeepestLastMember(candidate)
    if (dropped === undefined) return undefined
    candidate = dropped
  }
  return undefined
}

/** How many trailing members a preview may drop before it gives up. */
const MAX_PREVIEW_DROPS = 8

/**
 * The same document with the last member of its *deepest* non-empty container
 * removed.
 *
 * The incomplete part of a streamed document is the innermost thing being
 * written — an element of `elements`, not `elements` itself — so the cut has to
 * happen there. Dropping from the outside in would delete whole sections before
 * touching the one bad row.
 * @param {unknown} value - the parsed prefix.
 * @returns {unknown} the shortened value, or undefined when nothing is left to drop.
 */
function dropDeepestLastMember(value) {
  const path = deepestPath(value)
  if (path === undefined) return undefined
  return removeAt(value, path)
}

/**
 * The path to the last member of the deepest **array** that has one.
 *
 * A streamed document is a list of things being appended: inputs, elements,
 * series, nodes. The member most likely to be incomplete is the last element of
 * the innermost such list, so that is what a preview drops first. Objects are
 * only considered when no array has a member, because deleting a key from a
 * half-written element leaves an element that still fails.
 * @param {unknown} root - the parsed prefix.
 * @returns {Array<string|number>|undefined} the path, or undefined when nothing can be dropped.
 */
function deepestPath(root) {
  let bestArray
  let bestObject
  const walk = (node, path) => {
    if (Array.isArray(node)) {
      if (node.length > 0) bestArray = [...path, node.length - 1]
      node.forEach((child, index) => { walk(child, [...path, index]) })
      return
    }
    if (node !== null && typeof node === 'object') {
      const keys = Object.keys(node)
      if (keys.length > 0) bestObject = [...path, keys.at(-1)]
      for (const key of keys) walk(node[key], [...path, key])
    }
  }
  walk(root, [])
  return bestArray ?? bestObject
}

/** Rebuild `root` with the member at `path` removed, leaving the input untouched. */
function removeAt(root, path) {
  if (path.length === 0) return undefined
  const rebuild = (node, depth) => {
    const key = path[depth]
    const last = depth === path.length - 1
    if (Array.isArray(node)) {
      return last ? node.filter((_, index) => index !== key) : node.map((child, index) => (index === key ? rebuild(child, depth + 1) : child))
    }
    const copy = { ...node }
    if (last) delete copy[key]
    else copy[key] = rebuild(node[key], depth + 1)
    return copy
  }
  return rebuild(root, 0)
}

/**
 * Turn one fence body into a validated block.
 *
 * Properties arrive before the arrays that use them, so a partially received
 * object can still be a valid prefix: each object that does not parse yet is
 * cut back to its last `}` at depth 1. That is what lets a chart appear once its
 * `series` array closes rather than only at the end.
 *
 * @param {string} kind - `report`, `workflow` or `wait`.
 * @param {string} body - the text inside the fence.
 * @returns {{block?: object, problem?: string}} the block, or the reason it was refused.
 */
export function readBlock(kind, body) {
  let data
  try {
    data = JSON.parse(body)
  } catch (error) {
    return { problem: `JSON として読めません: ${error instanceof Error ? error.message : String(error)}` }
  }
  try {
    if (kind === 'report') return { block: readReportDocument(data) }
    if (kind === 'workflow') return { block: readWorkflow(data) }
    return { block: readWait(data) }
  } catch (error) {
    if (error instanceof DocumentProblem) return { problem: error.message }
    return { problem: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * The longest valid prefix of a partially received JSON value.
 *
 * A stream stops wherever it stops, often mid-string. Rather than guess, this
 * scans once and remembers every point where the text so far could be closed
 * into valid JSON: after a `}` or `]` that completes a value, and after a `,`
 * inside a container. The last such point wins, with the still-open containers
 * closed by their matching characters.
 *
 * Only cuts at a comma or a closing bracket are used, so a half-written number
 * or string never appears with a wrong value: the preview lags one element
 * behind the stream, which is the truthful position.
 *
 * @param {string} body - the incomplete fence body.
 * @returns {string|undefined} a parseable prefix, or undefined when none exists yet.
 */
export function lastCompleteValue(body) {
  const trimmed = typeof body === 'string' ? body.trim() : ''
  if (trimmed === '') return undefined
  if (parses(trimmed)) return trimmed
  /** The bracket characters still open, outermost first. */
  const stack = []
  let inString = false
  let escaped = false
  let best = -1
  let bestDepth = 0
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '}' || char === ']') {
      const expected = char === '}' ? '{' : '['
      if (stack.at(-1) !== expected) break
      stack.pop()
      best = index
      bestDepth = stack.length
      if (stack.length === 0) break
    } else if (char === '{' || char === '[') stack.push(char)
    else if (char === ',' && stack.length > 0) {
      // Everything before the comma is a complete sequence of members.
      best = index - 1
      bestDepth = stack.length
    }
  }
  if (best === -1) {
    // Nothing can be cut yet. Closing the open containers is valid only when
    // they are empty, so a body like `{` yields `{}` and one like `{"a":`
    // yields nothing — which is the truthful reading of a stream that early.
    if (inString || stack.length === 0) return undefined
    const emptyClose = trimmed + closersFor(stack)
    return parses(emptyClose) ? emptyClose : undefined
  }
  const head = trimmed.slice(0, best + 1)
  const candidate = head + closersFor(stack.slice(0, bestDepth))
  return parses(candidate) ? candidate : undefined
}

/** The characters that close a list of open containers. */
function closersFor(open) {
  let closers = ''
  for (let index = open.length - 1; index >= 0; index -= 1) {
    closers += open[index] === '{' ? '}' : ']'
  }
  return closers
}

/** Whether a string is valid JSON. */
function parses(text) {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/**
 * The legacy `wsr-workflow` block: labelled rows of steps, one highlighted.
 * @param {unknown} data - parsed JSON.
 * @returns {object} the workflow block.
 */
function readWorkflow(data) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new DocumentProblem('workflow/rows', '工程図は行の配列で指定します')
  }
  const rows = data.map((row, index) => {
    if (typeof row?.label !== 'string' || !Array.isArray(row.steps) || row.steps.length === 0
      || !row.steps.every(step => typeof step === 'string')) {
      throw new DocumentProblem('workflow/row', `工程 ${index + 1} の label か steps が不正です`)
    }
    const highlight = Number.isInteger(row.highlight) ? row.highlight : undefined
    return { label: row.label, steps: row.steps, highlight }
  })
  return { kind: 'workflow', rows }
}

/**
 * The legacy `wsr-wait` block: two sliders and two derived totals.
 * @param {unknown} data - parsed JSON.
 * @returns {object} the wait block.
 */
function readWait(data) {
  const valid = (value, max) => Number.isInteger(value) && value >= 0 && value <= max
  if (data === null || typeof data !== 'object'
    || !valid(data.checks, 500) || !valid(data.seconds, 60) || !valid(data.days, 366)) {
    throw new DocumentProblem('wait/values', '確認回数は0〜500、1回の待ち時間は0〜60秒、稼働日数は0〜366日で指定します')
  }
  return { kind: 'wait', checks: data.checks, seconds: data.seconds, days: data.days }
}
