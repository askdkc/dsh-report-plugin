/**
 * The streaming fence scanner.
 *
 * The LLM writes ordinary Markdown with fenced blocks in it. Prose belongs to
 * the host's Markdown renderer; a fence whose language names one of this
 * renderer's blocks belongs here. Scanning is *incremental*: an unterminated
 * fence is not an error, it is a block still being written, so the caller
 * re-scans the same growing buffer and the closed fence wins once it lands.
 *
 * The scanner decides only what is a fence and what is inside it. Turning that
 * into interface is `message.js`, and validating it is `schema.js`.
 */

/** Fence languages this renderer owns, mapped to the block kind they carry. */
const BLOCK_LANGUAGES = new Map([
  ['wsr-report', 'report'],
  ['wsr-workflow', 'workflow'],
  ['wsr-wait', 'wait'],
])

/**
 * One piece of a scanned message.
 *
 * @typedef {{kind: 'prose', text: string}} ProseSegment - text the host renders.
 * @typedef {{kind: 'fence', language: string, body: string, closed: boolean}} FenceSegment - a fence this renderer may own.
 */

/**
 * Split a Markdown message into prose and fenced segments.
 *
 * A fence whose language is not one of ours stays part of the prose, markers
 * and all, so an ordinary code example renders exactly as the author wrote it.
 * @param {string} markdown - the message as received so far.
 * @returns {Array<ProseSegment|FenceSegment>} the segments in source order.
 */
export function scanMessage(markdown) {
  const source = typeof markdown === 'string' ? markdown : ''
  const segments = []
  const fences = /^ {0,3}(`{3,}|~{3,})([^\n]*)\n/gm
  let cursor = 0
  for (let open; (open = fences.exec(source));) {
    const marker = open[1]
    const language = open[2].trim()
    const bodyStart = fences.lastIndex
    const close = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*\\r?$', 'gm')
    close.lastIndex = bodyStart
    const end = close.exec(source)
    const owned = BLOCK_LANGUAGES.has(language)
    if (end === null) {
      // Unterminated: either still streaming, or the author never closed it.
      if (owned) {
        if (cursor < open.index) segments.push({ kind: 'prose', text: source.slice(cursor, open.index) })
        segments.push({ kind: 'fence', language, body: source.slice(bodyStart), closed: false })
        cursor = source.length
      } else {
        // Not ours: hand the whole rest to the Markdown renderer unchanged.
        segments.push({ kind: 'prose', text: source.slice(cursor) })
        cursor = source.length
      }
      break
    }
    if (owned) {
      if (cursor < open.index) segments.push({ kind: 'prose', text: source.slice(cursor, open.index) })
      segments.push({ kind: 'fence', language, body: source.slice(bodyStart, end.index), closed: true })
    } else {
      // Keep the fence, its language and its markers inside the prose run so a
      // host renderer still highlights it.
      segments.push({ kind: 'prose', text: source.slice(cursor, close.lastIndex) })
    }
    cursor = close.lastIndex
    fences.lastIndex = close.lastIndex
  }
  if (cursor < source.length) segments.push({ kind: 'prose', text: source.slice(cursor) })
  return coalesce(segments)
}

/**
 * Merge neighbouring prose runs.
 *
 * A fence this renderer does not own is prose, so a message with ordinary code
 * examples produces several adjacent runs. Merging them means the host renderer
 * receives one continuous Markdown document rather than fragments — which is
 * the difference between a paragraph and a new paragraph after every example.
 * @param {Array<ProseSegment|FenceSegment>} segments - scanned segments.
 * @returns {Array<ProseSegment|FenceSegment>} segments with prose runs merged.
 */
function coalesce(segments) {
  const merged = []
  for (const segment of segments) {
    const previous = merged.at(-1)
    if (segment.kind === 'prose' && previous?.kind === 'prose') {
      previous.text += segment.text
      continue
    }
    // Copy so a merged run never mutates the object the caller might hold.
    merged.push(segment.kind === 'prose' ? { ...segment } : segment)
  }
  return merged
}

/**
 * The block kind a fence language names, or undefined for a language this
 * renderer does not own.
 * @param {string} language - the fence's language tag.
 * @returns {string|undefined} the kind.
 */
export function blockKindOf(language) {
  return BLOCK_LANGUAGES.get(language)
}
