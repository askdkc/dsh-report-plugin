import { scanMessage } from './value-ui/src/lib/parser.js'
import { createFirecrawlTools } from './firecrawl.js'
import { readFile } from 'node:fs/promises'

/**
 * Host half of the web-activity report bundle.
 *
 * A Session projection folds every committed `tool/call`/`tool/result` pair that
 * touched the web into one bounded, replayable report value. It reads the log
 * rather than any particular tool, because which web tool exists is a deployment
 * choice: this profile composes no `web_search` provider, and the agent reaches
 * the web through `web_fetch` and the `browse` MCP instead.
 *
 * The Client half renders that value in the right Sidebar. The fold owns no
 * subscriptions and no I/O, so it stays a pure function of the session log.
 */

/** Projection key the Client reads through `useProjection`. */
const KEY = 'webSearchReport'

/** Newest entries kept; older ones fall off the report. */
const MAX_ENTRIES = 60

/** Sources kept per entry. */
const MAX_SOURCES = 20

/** Unresolved calls remembered while their result is pending. */
const MAX_PENDING = 32

/** Caps that bound the persisted state and the wire value. */
const MAX_QUERIES = 10
const MAX_QUERY_CHARS = 200
const MAX_ARGS_CHARS = 20000
const MAX_URL_CHARS = 2048
const MAX_TITLE_CHARS = 300
const MAX_SNIPPET_CHARS = 400
const MAX_ANSWER_CHARS = 4000
const MAX_CALL_ID_CHARS = 200
const MAX_TOOL_CHARS = 120
const MAX_SITES = 8
const MAX_TOPIC_CHARS = 400
const MAX_REPORT_CHARS = 40000
const MAX_HEADINGS = 40
const MAX_HEADING_CHARS = 160
const MAX_CITATIONS = 60

/**
 * One web tool this projection understands.
 *
 * `queries` reads the call arguments; `sources` reads the settled result. A tool
 * absent from this table never reaches the report, so an unrelated tool that
 * happens to hold a URL cannot pollute it.
 */
const WEB_TOOLS = {
  /** The host's own search tool, when a search provider is configured. */
  web_search: {
    kind: 'search',
    queries(raw) {
      return Array.isArray(raw.queries) ? raw.queries : []
    },
    sources: searchMetaSources,
    answer: searchMetaAnswer,
    truncated: searchMetaTruncated,
  },
  /** The local Firecrawl search tool this plugin registers, with one query per call. */
  firecrawl_search: {
    kind: 'search',
    queries(raw) {
      const query = boundedText(raw.query, MAX_QUERY_CHARS)
      return query === undefined ? [] : [query]
    },
    sources: searchMetaSources,
    truncated: searchMetaTruncated,
  },
  /** The host's own fetch tool; its result names the final URL and the status. */
  web_fetch: {
    kind: 'fetch',
    queries(raw) {
      const url = boundedText(raw.url, MAX_URL_CHARS)
      return url === undefined ? [] : [url]
    },
    sources: fetchMetaSources,
    truncated: fetchMetaTruncated,
  },
  /** The local Firecrawl scrape tool this plugin registers; it reports the same meta as a fetch. */
  firecrawl_scrape: {
    kind: 'fetch',
    queries(raw) {
      const url = boundedText(raw.url, MAX_URL_CHARS)
      return url === undefined ? [] : [url]
    },
    sources: fetchMetaSources,
    truncated: fetchMetaTruncated,
  },
  /** Browser automation: the code names the tab and URL it drives. */
  'mcp__browse__execute': {
    kind: 'browser',
    queries(raw) {
      const found = []
      for (const candidate of [raw.url, ...extractUrls(raw.code)]) {
        const url = boundedText(candidate, MAX_URL_CHARS)
        if (url !== undefined && !found.includes(url)) found.push(url)
      }
      return found
    },
    sources(data) {
      // A browse result is a free-form script return, never a structured list.
      // The reply usually names the page the script settled on, so read the URLs
      // out of its text: that keeps a `snapshot()`-style call meaningful even
      // when its code named no URL of its own.
      return extractUrls(resultText(data)).slice(0, 1).map(url => ({ url }))
    },
  },
  'mcp__browse__navigate': {
    kind: 'browser',
    queries(raw) {
      const url = boundedText(raw.url, MAX_URL_CHARS)
      return url === undefined ? [] : [url]
    },
    sources(data) {
      return extractUrls(resultText(data)).slice(0, 1).map(url => ({ url }))
    },
  },
}

/** Whether a value is a plain JSON object. */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Read a bounded string, or undefined for any other value. */
function boundedText(value, max) {
  return typeof value === 'string' && value.length > 0 ? value.slice(0, max) : undefined
}

/** Sources reported by a search tool's result metadata. */
function searchMetaSources(data) {
  const meta = isRecord(data.meta) ? data.meta : undefined
  if (meta === undefined || !Array.isArray(meta.sources)) return []
  return meta.sources.map(readSource).filter(source => source !== undefined)
}

/** Whether a search result was reported as cut. */
function searchMetaTruncated(data) {
  return isRecord(data.meta) && data.meta.truncated === true
}

/** The optional answer attached to a search result. */
function searchMetaAnswer(data) {
  return isRecord(data.meta) ? boundedText(data.meta.answer, MAX_ANSWER_CHARS) : undefined
}

/** The final URL and status reported by a fetch tool's result metadata. */
function fetchMetaSources(data) {
  const meta = isRecord(data.meta) ? data.meta : undefined
  const url = meta === undefined ? undefined : boundedText(meta.url, MAX_URL_CHARS)
  if (url === undefined) return []
  const status = readStatus(meta)
  return [{
    url,
    ...status === undefined ? {} : { status },
  }]
}

/** Whether a fetch result was reported as truncated. */
function fetchMetaTruncated(data) {
  return isRecord(data.meta) && data.meta.truncated === true
}

/** The HTTP status of one `web_fetch` result, when the provider reported one. */
function readStatus(meta) {
  return typeof meta.statusCode === 'number' && Number.isFinite(meta.statusCode) ? meta.statusCode : undefined
}

/** Read an accepted web source, dropping fields that are not strings. */
function readSource(value) {
  if (!isRecord(value)) return undefined
  const url = boundedText(value.url, MAX_URL_CHARS)
  if (url === undefined) return undefined
  const title = boundedText(value.title, MAX_TITLE_CHARS)
  const snippet = boundedText(value.snippet, MAX_SNIPPET_CHARS)
  const publishedAt = boundedText(value.publishedAt, MAX_TITLE_CHARS)
  const status = typeof value.status === 'number' ? value.status : undefined
  return {
    url,
    ...title === undefined ? {} : { title },
    ...snippet === undefined ? {} : { snippet },
    ...publishedAt === undefined ? {} : { publishedAt },
    ...status === undefined ? {} : { status },
  }
}

/**
 * Every absolute URL a browse script mentions, in source order. The script is
 * untrusted text, so this reads only quoted literals and never executes it.
 * @param {unknown} code - the `code` argument of a browse call.
 * @returns {string[]} the URLs found.
 */
function extractUrls(code) {
  if (typeof code !== 'string') return []
  const found = []
  for (const match of code.slice(0, MAX_ARGS_CHARS).matchAll(/['"`](https?:\/\/[^'"`\s]+)['"`]/gu)) {
    const url = match[1]
    if (url !== undefined && !found.includes(url)) found.push(url)
  }
  return found
}

/**
 * The plain text a message carries, joined across its text blocks. Reasoning and
 * tool-call blocks are not part of what the user reads, so they are skipped.
 * @param {object} message - a user or assistant message payload.
 * @returns {string} the joined text, empty when the message has none.
 */
function messageText(message) {
  if (!isRecord(message) || !Array.isArray(message.content)) return ''
  let text = ''
  for (const block of message.content) {
    if (isRecord(block) && block.type === 'text' && typeof block.text === 'string') text += block.text
  }
  return text
}

/**
 * The plain text one tool result carries. A browse reply is JSON or prose inside
 * its text blocks, so scanning the joined text finds the page it touched.
 * @param {object} data - the `tool/result` payload.
 * @returns {string} the joined text, empty when the result has none.
 */
function resultText(data) {
  const message = data.message
  if (!isRecord(message) || !Array.isArray(message.content)) return ''
  let text = ''
  for (const block of message.content) {
    if (isRecord(block) && typeof block.text === 'string') text += block.text
  }
  return text
}

/** Parse a tool call's JSON arguments, or undefined when they are unusable. */
function readArguments(rawArguments) {
  const raw = boundedText(rawArguments, MAX_ARGS_CHARS)
  if (raw === undefined) return undefined
  try {
    const parsed = JSON.parse(raw)
    return isRecord(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * The deduplicated, capped labels one call contributes as its query line. A tool
 * that names only whitespace names nothing, so the result can be empty.
 */
function readQueries(tool, raw) {
  const queries = []
  for (const candidate of tool.queries(raw).slice(0, MAX_QUERIES)) {
    if (typeof candidate !== 'string') continue
    const trimmed = candidate.slice(0, MAX_QUERY_CHARS).trim()
    if (trimmed.length > 0 && !queries.includes(trimmed)) queries.push(trimmed)
  }
  return queries
}

/** The report entry a settled call produces, or undefined when it carries nothing. */
function readResult(tool, data) {
  if (isRecord(data.message) && data.message.isError === true) {
    const failure = data.error
    const code = isRecord(failure) && typeof failure.code === 'string' && failure.code.length > 0
      ? failure.code
      : 'WEB_ACTIVITY_FAILED'
    // A failed call carries the same shape as a settled one, so the report never
    // has to test for absent fields while it renders an entry.
    return { sources: [], truncated: false, error: code }
  }
  const sources = []
  for (const source of tool.sources(data).slice(0, MAX_SOURCES)) {
    if (source !== undefined) sources.push(source)
  }
  const answer = tool.answer === undefined ? undefined : tool.answer(data)
  const truncated = tool.truncated === undefined ? false : tool.truncated(data)
  // A fetch that yielded no structured source still records what it reached, so
  // the call's own URL keeps the entry meaningful.
  if (sources.length === 0 && answer === undefined && !truncated) return undefined
  return {
    sources,
    truncated,
    ...answer === undefined ? {} : { answer },
  }
}

/** Drop the oldest pending calls once the pending table outgrows its cap. */
function trimPending(pending) {
  const keys = Object.keys(pending)
  if (keys.length <= MAX_PENDING) return pending
  const kept = {}
  for (const key of keys.slice(keys.length - MAX_PENDING)) kept[key] = pending[key]
  return kept
}

/**
 * Insert one settled entry by the call time it started, keeping the report in
 * the order the agent requested pages even when parallel calls settle out of
 * order. Calls with the same timestamp keep their settlement order. Drop the
 * oldest entries past the report cap.
 */
function appendEntry(entries, entry) {
  const next = [...entries]
  let index = next.length
  while (index > 0 && next[index - 1].at > entry.at) index -= 1
  next.splice(index, 0, entry)
  return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next
}

/** The URL a source contributes, or undefined when it has none. */
function sourceUrl(source) {
  return boundedText(source.url, MAX_URL_CHARS)
}

/** The distinct sites across every entry, newest first, capped for the wire. */
function sitesOf(entries) {
  const seen = []
  for (let index = entries.length - 1; index >= 0 && seen.length < MAX_SITES; index -= 1) {
    const entry = entries[index]
    for (const source of entry.sources) {
      const url = sourceUrl(source)
      if (url === undefined) continue
      let site
      try {
        site = new URL(url).hostname.replace(/^www\./u, '')
      } catch {
        continue
      }
      if (site.length > 0 && !seen.includes(site)) seen.push(site)
      if (seen.length >= MAX_SITES) break
    }
  }
  return seen
}

/**
 * Fold one event into the report state. An event this unit does not own returns
 * the same state reference, so the projection registry performs no downstream work.
 * @param {object} state - report state covering every prior event.
 * @param {object} event - the next committed session event.
 * @returns {object} the next state (the same reference when unrelated).
 */
function fold(state, event) {
  if (event.type === 'turn/start') {
    // A `user/message` carries no turn of its own, so the open turn is what
    // places the prompt that started it.
    const turn = typeof event.data.turn === 'number' ? event.data.turn : state.turn
    return turn === state.turn ? state : { ...state, turn }
  }
  if (event.type === 'user/message') {
    // Only the human's own prompt opens a report section; injected context,
    // skill catalogs and time notices are machinery, not the request.
    if (!isRecord(event.data.source) || event.data.source.kind !== 'user') return state
    const topic = messageText(event.data).slice(0, MAX_TOPIC_CHARS).trim()
    if (topic.length === 0) return state
    const turnKey = String(state.turn)
    if (state.topics[turnKey] === topic) return state
    return { ...state, topics: { ...state.topics, [turnKey]: topic } }
  }
  if (event.type === 'assistant/message') {
    // A step's text may be empty (a tool-only step) and earlier steps narrate
    // progress; the report is the last substantive answer of the turn.
    const text = messageText(event.data.message)
    if (text.trim().length === 0) return state
    const turnKey = String(event.data.turn)
    const bounded = text.slice(0, MAX_REPORT_CHARS)
    if (state.answers[turnKey] === bounded) return state
    return {
      ...state,
      answers: { ...state.answers, [turnKey]: bounded },
      at: { ...state.at, [turnKey]: event.time },
    }
  }
  if (event.type === 'tool/call') {
    const name = boundedText(event.data.name, MAX_TOOL_CHARS)
    const tool = name === undefined ? undefined : WEB_TOOLS[name]
    if (tool === undefined) return state
    const callId = boundedText(event.data.callId, MAX_CALL_ID_CHARS)
    const raw = readArguments(event.data.arguments)
    if (callId === undefined || raw === undefined) return state
    // `web_search` and `web_fetch` name what they act on; without it the call is
    // unusable. A browse script may act on a tab opened earlier and let its reply
    // supply the page, so only that kind may name nothing.
    const queries = readQueries(tool, raw)
    if (queries.length === 0 && tool.kind !== 'browser') return state
    return {
      ...state,
      pending: trimPending({
        ...state.pending,
        [callId]: { tool: name, kind: tool.kind, queries, at: event.time, turn: event.data.turn, step: event.data.step },
      }),
    }
  }
  if (event.type === 'turn/end') {
    // A call whose result never landed belongs to a cancelled or failed turn;
    // results always land inside their turn, so drop the leftovers rather than
    // leaving a "still running" strip that can never clear.
    return Object.keys(state.pending).length === 0 ? state : { ...state, pending: {} }
  }
  if (event.type !== 'tool/result') return state
  const callId = isRecord(event.data.message) && isRecord(event.data.message.source)
    ? boundedText(event.data.message.source.callId, MAX_CALL_ID_CHARS)
    : undefined
  if (callId === undefined || !Object.hasOwn(state.pending, callId)) return state
  const pending = state.pending[callId]
  // The fold that recorded this call already resolved the tool; a name that is
  // no longer in the table simply records the call without a structured outcome.
  const tool = WEB_TOOLS[pending.tool]
  const resolved = tool === undefined ? undefined : readResult(tool, event.data)
  const pendingRest = { ...state.pending }
  delete pendingRest[callId]
  if (resolved === undefined || (pending.queries.length === 0 && resolved.sources.length === 0)) {
    // The call reached the web but carried nothing readable. A call that named
    // neither a page nor a reply would add an empty row, so it is dropped; one
    // that named nothing but settled on a page keeps that page.
    if (pending.queries.length === 0) return { ...state, pending: pendingRest }
    const entry = { callId, kind: pending.kind, at: pending.at, turn: pending.turn, step: pending.step, queries: pending.queries, sources: [], truncated: false }
    return { ...state, entries: appendEntry(state.entries, entry), pending: pendingRest }
  }
  const entry = {
    callId,
    kind: pending.kind,
    at: pending.at,
    turn: pending.turn,
    step: pending.step,
    queries: pending.queries,
    ...resolved,
  }
  return { ...state, entries: appendEntry(state.entries, entry), pending: pendingRest }
}

/**
 * Views are rebuilt only when one of their inputs changes, and they reuse the
 * previous object when nothing advanced, so the registry's `Object.is` gate
 * suppresses needless publication.
 */
const viewCache = new WeakMap()

/** @param {object} state - report state. @returns {object} the client view. */
function view(state) {
  const pendingCount = Object.keys(state.pending).length
  const sections = sectionsOf(state)
  const cached = viewCache.get(sections)
  if (cached !== undefined && cached.pending === pendingCount && cached.entries === state.entries) return cached
  const next = { sections, entries: state.entries, pending: pendingCount, sites: sitesOf(state.entries) }
  viewCache.set(sections, next)
  return next
}

/**
 * The headings a report carries, in order, as an outline a reader can scan.
 * Only `##`..`####` count: a single `#` would compete with the document title,
 * and deeper levels are prose emphasis rather than structure.
 * @param {string} markdown - the written report.
 * @returns {object[]} one entry per heading.
 */
function headingsOf(markdown) {
  const headings = []
  let fenced = false
  for (const line of markdown.split('\n')) {
    if (/^\s*```/u.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue
    const match = /^(#{2,4})\s+(.+)$/u.exec(line)
    if (match === null) continue
    const text = match[2].replace(/[*_`]/gu, '').trim().slice(0, MAX_HEADING_CHARS)
    if (text.length === 0) continue
    headings.push({ level: match[1].length, text })
    if (headings.length >= MAX_HEADINGS) break
  }
  return headings
}

/**
 * Every source the report links to, in first-citation order. A reader of the
 * document sees numbered references rather than 24 bare URLs in the prose.
 * @param {string} markdown - the written report.
 * @returns {object[]} the cited pages.
 */
function citationsOf(markdown) {
  const cited = new Map()
  function add(url, title) {
    if (cited.size >= MAX_CITATIONS || cited.has(url) || typeof url !== 'string'
      || !/^https?:\/\//iu.test(url) || url.length > MAX_URL_CHARS || !URL.canParse(url)) return
    cited.set(url, { url, ...(title ? { title: boundedText(title, MAX_TITLE_CHARS) } : {}) })
  }
  for (const part of scanMessage(markdown)) {
    if (part.kind === 'prose') {
      for (const match of part.text.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/gu)) {
        add(match[2], match[1].replace(/[*_`]/gu, '').trim())
      }
    } else if (part.closed && part.language === 'wsr-report') {
      let block
      try { block = JSON.parse(part.body) } catch { continue }
      if (!Array.isArray(block?.sources)) continue
      for (const source of block.sources) {
        if (typeof source?.label === 'string') add(source.url, source.label)
      }
    }
    if (cited.size >= MAX_CITATIONS) break
  }
  return [...cited.values()]
}

/**
 * The document a report reads as: its own title, its outline, its citations.
 * @param {string} markdown - the written report.
 * @param {string} fallbackTitle - the human prompt, when the report has no heading.
 * @returns {object} the document shape the Client renders.
 */
function documentOf(markdown, fallbackTitle) {
  const headings = headingsOf(markdown)
  const first = headings.find(heading => heading.level === 2) ?? headings[0]
  return {
    title: first === undefined ? fallbackTitle : first.text,
    headings,
    citations: citationsOf(markdown),
  }
}

/**
 * Sections are rebuilt only when the tables they read change, so `view` can keep
 * publishing the same reference while an unrelated turn or call advances.
 */
const sectionCache = new WeakMap()

/**
 * The written report: one section per turn that has both a human prompt and a
 * settled answer, newest last. A turn still answering, or one the user only
 * prompted, contributes nothing readable yet.
 * @param {object} state - report state.
 * @returns {object[]} the sections, and the activity each turn caused.
 */
function sectionsOf(state) {
  // Sections carry both the written text and that turn's activity, so a change to
  // either table invalidates them.
  const byAnswers = sectionCache.get(state.topics)
  const byEntries = byAnswers === undefined ? undefined : byAnswers.get(state.answers)
  const cached = byEntries === undefined ? undefined : byEntries.get(state.entries)
  if (cached !== undefined) return cached
  const built = buildSections(state)
  if (byAnswers === undefined) sectionCache.set(state.topics, new WeakMap([[state.answers, new WeakMap([[state.entries, built]])]]))
  else if (byEntries === undefined) byAnswers.set(state.answers, new WeakMap([[state.entries, built]]))
  else byEntries.set(state.entries, built)
  return built
}

/** Build one section per answered turn; called only when the section inputs change. */
function buildSections(state) {
  const turns = Object.keys(state.answers)
    .map(Number)
    .filter(turn => Number.isFinite(turn) && typeof state.topics[String(turn)] === 'string')
    .sort((left, right) => left - right)
  return turns.map((turn) => {
    const report = state.answers[String(turn)]
    const topic = state.topics[String(turn)]
    return {
      turn,
      topic,
      report,
      document: documentOf(report, topic),
      at: state.at[String(turn)],
      entries: state.entries.filter(entry => entry.turn === turn),
    }
  })
}

/**
 * Validate persisted state before it seeds a fold.
 * @param {unknown} value - the stored state of one Session.
 * @returns {object} the accepted state.
 */
function parseState(value) {
  if (!isRecord(value) || !Array.isArray(value.entries) || !isRecord(value.pending)
    || !isRecord(value.topics) || !isRecord(value.answers) || !isRecord(value.at) || typeof value.turn !== 'number') {
    throw new TypeError('webSearchReport state must hold turn, entries, pending, topics, answers and at')
  }
  const entries = value.entries.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.callId !== 'string' || !Array.isArray(entry.queries)) {
      throw new TypeError(`webSearchReport state entry ${index} is malformed`)
    }
    if (entry.queries.some(query => typeof query !== 'string')) {
      throw new TypeError(`webSearchReport state entry ${index} holds a non-string query`)
    }
    if (!Array.isArray(entry.sources)) {
      throw new TypeError(`webSearchReport state entry ${index} holds no sources array`)
    }
    return entry
  })
  const pending = {}
  for (const [callId, entry] of Object.entries(value.pending)) {
    if (!isRecord(entry) || !Array.isArray(entry.queries) || typeof entry.tool !== 'string') {
      throw new TypeError(`webSearchReport pending ${callId} is malformed`)
    }
    pending[callId] = entry
  }
  const topics = {}
  for (const [turnKey, topic] of Object.entries(value.topics)) {
    if (typeof topic !== 'string') throw new TypeError(`webSearchReport topic ${turnKey} is not text`)
    topics[turnKey] = topic
  }
  const answers = {}
  for (const [turnKey, answer] of Object.entries(value.answers)) {
    if (typeof answer !== 'string') throw new TypeError(`webSearchReport answer ${turnKey} is not text`)
    answers[turnKey] = answer
  }
  const at = {}
  for (const [turnKey, time] of Object.entries(value.at)) {
    if (typeof time !== 'number') throw new TypeError(`webSearchReport time ${turnKey} is not a number`)
    at[turnKey] = time
  }
  return { turn: value.turn, entries, pending, topics, answers, at }
}

/**
 * Validate a published view. The fold produced it from validated events, so the
 * check stays a cheap shape guard rather than a second deep parse on every frame.
 * @param {unknown} value - the candidate view.
 * @returns {object} the same view.
 */
function parseView(value) {
  if (!isRecord(value) || !Array.isArray(value.sections) || !Array.isArray(value.entries)
    || typeof value.pending !== 'number' || !Array.isArray(value.sites)) {
    throw new TypeError('webSearchReport view must carry sections, entries, a pending count and sites')
  }
  return value
}

/** The unit the registry drives over every committed session event. */
const definition = {
  key: KEY,
  // Version 6 adds the local Firecrawl tools. An older checkpoint is discarded
  // on mismatch and refolded, so earlier Firecrawl calls join the report too.
  stateVersion: 6,
  stateSchema: { parse: parseState },
  init: () => ({ turn: 0, entries: [], pending: {}, topics: {}, answers: {}, at: {} }),
  apply: fold,
  wire: { viewSchema: { parse: parseView }, view, summary: false },
}

const skillNames = ['dsh-report-writing', 'dsh-report-visuals', 'dsh-research-workflow']

/**
 * Always-visible pointer that routes research requests to the bundled
 * research-workflow skill. The procedure loads on demand, so the system
 * prompt keeps only the trigger instead of the whole manual.
 */
const RESEARCH_PROMPT = [
  'Research requests (for example 調べて, 調査して, リサーチして): when the user asks you to research, investigate, fact-check, compare or verify something that needs external sources, load the `dsh-research-workflow` skill before searching or answering, and follow it.',
  'Do not load it for trivial questions or ordinary local code reading; the requested format and language still take precedence.',
].join(' ')

async function readReportSkill(name) {
  const file = new URL(`./skills/${name}/SKILL.md`, import.meta.url)
  const markdown = await readFile(file, 'utf8')
  const [, description, content] = /^---\nname: [^\n]+\ndescription: ([^\n]+)\n---\n([\s\S]+)$/u.exec(markdown)
  return { name, description, content, source: 'bundled' }
}

export const inject = ['sessionProjections', 'systemPrompt', 'skills', 'tools']

/**
 * Register the report unit and the local Firecrawl tools on this plugin's fiber.
 * @param {object} ctx - owning plugin context.
 * @param {object} [config] - optional plugin config; `firecrawl.baseURL`,
 *   `firecrawl.apiKey`, and `firecrawl.timeoutMs` override the defaults.
 * @returns {Promise<void>} when the unit is ready.
 */
export async function apply(ctx, config = {}) {
  const skills = await Promise.all(skillNames.map(readReportSkill))
  for (const skill of skills) ctx.skills.register(skill)
  ctx.systemPrompt.section({ name: 'web-search-report:answers', order: 200, text: skills[0].content })
  ctx.systemPrompt.section({ name: 'web-search-report:research', order: 201, text: RESEARCH_PROMPT })
  for (const tool of createFirecrawlTools(config)) ctx.tools.register(tool)
  await ctx.sessionProjections.register(definition)
}
