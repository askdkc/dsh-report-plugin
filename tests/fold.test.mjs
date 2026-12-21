/**
 * Focused checks of the Host fold against real committed event shapes.
 *
 * The `web_fetch`, `web_search` and browse payloads below are copied from this
 * machine's own Session logs, so the fold is exercised on what the tools really
 * emit rather than on an idealized guess.
 *
 * Run with `node --test tests/fold.test.mjs`.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as plugin from '../index.js'

/** Load the module and capture the definition it registers. */
async function loadDefinition() {
  const captured = { skills: [], tools: [], sections: [] }
  const ctx = {
    sessionProjections: { register: async definition => { captured.definition = definition } },
    skills: { register: skill => captured.skills.push(skill) },
    systemPrompt: { section: section => { captured.sections.push(section) } },
    tools: { register: tool => { captured.tools.push(tool) } },
  }
  await plugin.apply(ctx)
  return captured
}

const { definition, sections, skills } = await loadDefinition()
const answers = sections.find(section => section.name === 'web-search-report:answers')

test('loading the plugin gives DSH conditional report guidance', () => {
  assert.equal(answers?.name, 'web-search-report:answers')
  assert.match(answers.text, /report/i)
  assert.match(answers.text, /simple questions/i)
  assert.equal(answers.text, skills[0].content)
  assert.match(answers.text, /dsh-report-visuals/)
  assert.match(skills[1].content, /wsr-report/)
  assert.match(skills[1].content, /wsr-wait/)
})

/** One committed `tool/call` event. */
function callEvent(seq, callId, name, args, time = 1_000, turn = 1) {
  return {
    seq,
    time,
    type: 'tool/call',
    data: { turn, step: 1, callId, name, arguments: JSON.stringify(args) },
  }
}

/** One committed successful `tool/result` event. */
function resultEvent(seq, callId, content, meta, time = 1_100) {
  return {
    seq,
    time,
    type: 'tool/result',
    data: {
      turn: 1,
      step: 1,
      message: { role: 'tool', source: { kind: 'tool', callId }, content, isError: false },
      ...meta === undefined ? {} : { meta },
    },
  }
}

/** One committed failed `tool/result` event. */
function failedResultEvent(seq, callId, code, time = 1_100) {
  return {
    seq,
    time,
    type: 'tool/result',
    data: {
      turn: 1,
      step: 1,
      message: { role: 'tool', source: { kind: 'tool', callId }, content: [], isError: true },
      error: { name: 'WebError', code },
    },
  }
}

/** One committed human prompt. */
function userEvent(seq, text, time = 900) {
  return { seq, time, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } } }
}

/** One committed turn opening. */
function turnStartEvent(seq, turn, time = 800) {
  return { seq, time, type: 'turn/start', data: { turn } }
}

/** One committed injected context message, which is not the human's request. */
function injectedEvent(seq, text, time = 901) {
  return { seq, time, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text }], source: { kind: 'runtime-context' } } }
}

/** One committed assistant message. */
function assistantEvent(seq, turn, step, text, time = 950) {
  return { seq, time, type: 'assistant/message', data: { turn, step, message: { role: 'assistant', content: [{ type: 'text', text }] } } }
}

/** One committed turn ending. */
function turnEndEvent(seq, time = 2_000) {
  return { seq, time, type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } }
}

/** Fold a sequence of events from the empty state. */
function foldAll(events, initial = definition.init()) {
  return events.reduce((state, event) => definition.apply(state, event), initial)
}

/** The published view of a sequence. */
function viewOf(events) {
  return definition.wire.view(foldAll(events))
}

const TEXT = [{ type: 'text', text: 'body' }]

test('a real web_fetch call becomes one report entry', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://en.wikipedia.org/wiki/Software_factory' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://en.wikipedia.org/wiki/Software_factory', statusCode: 200, truncated: true }),
  ])
  assert.equal(view.entries.length, 1)
  const entry = view.entries[0]
  assert.equal(entry.kind, 'fetch')
  assert.deepEqual(entry.queries, ['https://en.wikipedia.org/wiki/Software_factory'])
  assert.equal(entry.sources[0].url, 'https://en.wikipedia.org/wiki/Software_factory')
  assert.equal(entry.sources[0].status, 200)
  assert.equal(entry.truncated, true)
  assert.equal(view.pending, 0)
})

test('a fetch that reports no meta still appears with its URL', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com/a' }),
    resultEvent(2, 'c1', TEXT),
  ])
  assert.equal(view.entries.length, 1)
  assert.deepEqual(view.entries[0].queries, ['https://example.com/a'])
  assert.deepEqual(view.entries[0].sources, [])
})

test('a real web_search call keeps its sources and answer', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_search', { queries: ['dsh docs'] }),
    resultEvent(2, 'c1', TEXT, {
      sources: [{ url: 'https://example.com/a', title: 'A', snippet: 'first' }],
      truncated: false,
      answer: 'An answer',
    }),
  ])
  const entry = view.entries[0]
  assert.equal(entry.kind, 'search')
  assert.deepEqual(entry.queries, ['dsh docs'])
  assert.equal(entry.answer, 'An answer')
  assert.equal(entry.sources[0].title, 'A')
})

test('a DSH 0.3 multi-query web_search keeps every source field and the truncation flag', () => {
  const sources = Array.from({ length: 10 }, (_, index) => ({
    url: `https://example.com/${index}`,
    title: `Result ${index}`,
    snippet: `Excerpt ${index}`,
    publishedAt: '2026-12-14',
    summary: 'Model-only summary that presentation meta omits',
  }))
  const view = viewOf([
    callEvent(1, 'c1', 'web_search', { queries: ['first query', 'second query'] }),
    resultEvent(2, 'c1', TEXT, { sources, truncated: true }),
  ])
  const entry = view.entries[0]
  assert.deepEqual(entry.queries, ['first query', 'second query'])
  assert.equal(entry.truncated, true)
  assert.equal(entry.sources.length, 10)
  assert.deepEqual(entry.sources[9], {
    url: 'https://example.com/9', title: 'Result 9', snippet: 'Excerpt 9', publishedAt: '2026-12-14',
  })
})

test('parallel tool calls from DSH 0.3 settle by callId when results arrive out of order', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com/a' }, 1_000),
    callEvent(2, 'c2', 'web_search', { queries: ['second'] }, 1_001),
    callEvent(3, 'c3', 'web_fetch', { url: 'https://example.com/c' }, 1_002),
    resultEvent(4, 'c3', TEXT, { url: 'https://example.com/c', statusCode: 200, truncated: false }, 1_100),
    resultEvent(5, 'c1', TEXT, { url: 'https://example.com/a', statusCode: 200, truncated: false }, 1_110),
    resultEvent(6, 'c2', TEXT, {
      sources: [{ url: 'https://example.com/b', title: 'B', snippet: 'found' }],
      truncated: false,
    }, 1_120),
  ])
  assert.equal(view.pending, 0)
  assert.equal(view.entries.length, 3)
  // Parallel results arrive in any order; the report keeps the requested order.
  assert.deepEqual(view.entries.map(entry => entry.queries[0]), [
    'https://example.com/a', 'second', 'https://example.com/c',
  ])
  assert.deepEqual(view.entries.map(entry => entry.kind), ['fetch', 'search', 'fetch'])
  assert.equal(view.entries[1].sources[0].url, 'https://example.com/b')
})

test('a DSH 0.3 assistant message keeps only its text blocks', () => {
  const event = {
    seq: 2, time: 950, type: 'assistant/message', surfaceOp: 'append',
    data: {
      turn: 1, step: 1, stream: [],
      message: {
        role: 'assistant',
        source: { kind: 'model', provider: 'kiokuko-opencode-go-3b4d84cc', model: 'deepseek-v4.1-flash' },
        content: [
          { type: 'reasoning', text: 'Private reasoning must not become report text.' },
          { type: 'tool-call', id: 'call_1', name: 'web_search', arguments: '{"queries":["x"]}' },
          { type: 'text', text: '## 結論\n\n表示される本文' },
        ],
      },
    },
  }
  const view = viewOf([turnStartEvent(1, 1), userEvent(1, '調べて'), event])
  assert.equal(view.sections[0].report, '## 結論\n\n表示される本文')
  assert.deepEqual(view.sections[0].document.headings, [{ level: 2, text: '結論' }])
})

test('a real browse execute call records the page it drove', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'mcp__browse__execute', {
      tab: 'ddg',
      code: "await page.goto('https://duckduckgo.com/?q=software+factory', { waitUntil: 'domcontentloaded' });\nreturn await page.title();",
    }),
    resultEvent(2, 'c1', TEXT),
  ])
  const entry = view.entries[0]
  assert.equal(entry.kind, 'browser')
  assert.deepEqual(entry.queries, ['https://duckduckgo.com/?q=software+factory'])
})

test('a browse reply contributes the page it settled on', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'mcp__browse__execute', { tab: 'wsr', code: 'return 1' }),
    resultEvent(2, 'c1', [{ type: 'text', text: '{"url":"https://duckduckgo.com/?q=x","title":"x at DuckDuckGo"}' }]),
  ])
  assert.equal(view.entries.length, 1)
  assert.deepEqual(view.entries[0].queries, [])
  assert.deepEqual(view.entries[0].sources, [{ url: 'https://duckduckgo.com/?q=x' }])
})

test('the distinct sites of every entry are summarised', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://en.wikipedia.org/wiki/A' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://en.wikipedia.org/wiki/A', statusCode: 200, truncated: false }),
    callEvent(3, 'c2', 'web_fetch', { url: 'https://www.circleci.com/blog/x' }),
    resultEvent(4, 'c2', TEXT, { url: 'https://www.circleci.com/blog/x', statusCode: 200, truncated: false }),
    callEvent(5, 'c3', 'web_fetch', { url: 'https://en.wikipedia.org/wiki/B' }),
    resultEvent(6, 'c3', TEXT, { url: 'https://en.wikipedia.org/wiki/B', statusCode: 200, truncated: false }),
  ])
  // Newest first, and a repeated site appears once.
  assert.deepEqual(view.sites, ['en.wikipedia.org', 'circleci.com'])
})

test('an unrelated tool never reaches the report', () => {
  const state = foldAll([
    callEvent(1, 'c1', 'bash', { command: 'curl https://example.com' }),
    callEvent(2, 'c2', 'read', { file_path: '/tmp/https://example.com' }),
  ])
  assert.equal(state.entries.length, 0)
  assert.deepEqual(state.pending, {})
})

test('an unrelated tool event returns the same state reference', () => {
  const state = foldAll([callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' })])
  assert.equal(definition.apply(state, callEvent(2, 'c2', 'bash', { command: 'ls' })), state)
  assert.equal(definition.apply(state, { seq: 3, time: 0, type: 'step/start', data: { turn: 1, step: 2 } }), state)
})

test('a failed fetch is recorded with its code', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://duckduckgo.com/html/?q=x' }),
    failedResultEvent(2, 'c1', 'WEB_FETCH_STATUS'),
  ])
  assert.equal(view.entries.length, 1)
  assert.equal(view.entries[0].error, 'WEB_FETCH_STATUS')
  assert.deepEqual(view.entries[0].sources, [])
})

test('a running call is visible before it settles', () => {
  const running = foldAll([callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' })])
  assert.equal(definition.wire.view(running).pending, 1)
  assert.equal(definition.wire.view(running).entries.length, 0)
  const settled = definition.apply(running, resultEvent(2, 'c1', TEXT, { url: 'https://example.com', statusCode: 200, truncated: false }))
  assert.equal(definition.wire.view(settled).pending, 0)
  assert.equal(definition.wire.view(settled).entries.length, 1)
})

test('a turn that ends without a result clears the leftover call', () => {
  const running = foldAll([callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' })])
  const ended = definition.apply(running, turnEndEvent(2))
  assert.equal(definition.wire.view(ended).pending, 0)
  assert.deepEqual(definition.stateSchema.parse(JSON.parse(JSON.stringify(ended))).pending, {})
})

test('a turn/end with nothing running keeps the state reference', () => {
  const idle = foldAll([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://example.com', statusCode: 200, truncated: false }),
  ])
  assert.equal(definition.apply(idle, turnEndEvent(3)), idle)
})

test('unusable arguments never register a call', () => {
  const broken = { seq: 1, time: 0, type: 'tool/call', data: { turn: 1, step: 1, callId: 'c1', name: 'web_fetch', arguments: '{not json' } }
  const empty = callEvent(2, 'c2', 'web_fetch', { url: '   ' })
  assert.deepEqual(foldAll([broken, empty]).pending, {})
})

test('a web call naming nothing settles without leaving an empty row', () => {
  // A browse script may act on a tab opened earlier; with no URL in the code and
  // no page in the reply there is nothing to show, so no entry is written.
  const view = viewOf([
    callEvent(1, 'c1', 'mcp__browse__execute', { tab: 'wsr', code: 'return 1' }),
    resultEvent(2, 'c1', TEXT),
  ])
  assert.equal(view.entries.length, 0)
  assert.equal(view.pending, 0)
})

test('the view keeps its reference until a value it carries changes', () => {
  const state = foldAll([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://example.com', statusCode: 200, truncated: false }),
  ])
  const first = definition.wire.view(state)
  assert.equal(definition.wire.view(state), first)
  const unrelated = definition.apply(state, { seq: 3, time: 0, type: 'step/start', data: { turn: 1, step: 2 } })
  assert.equal(definition.wire.view(unrelated), first)
  const running = definition.apply(state, callEvent(4, 'c2', 'web_fetch', { url: 'https://example.com/2' }))
  assert.notEqual(definition.wire.view(running), first)
  assert.equal(definition.wire.view(running).pending, 1)
})

test('the newest entries survive the report cap', () => {
  const events = []
  for (let index = 0; index < 70; index += 1) {
    events.push(callEvent(index * 2, `c${index}`, 'web_fetch', { url: `https://example.com/${index}` }))
    events.push(resultEvent(index * 2 + 1, `c${index}`, TEXT, { url: `https://example.com/${index}`, statusCode: 200, truncated: false }))
  }
  const view = definition.wire.view(foldAll(events))
  assert.equal(view.entries.length, 60)
  assert.deepEqual(view.entries.at(-1).queries, ['https://example.com/69'])
  assert.deepEqual(view.entries[0].queries, ['https://example.com/10'])
})

test('the settled state passes its own schema and survives a reload', () => {
  const state = foldAll([
    callEvent(1, 'c1', 'web_fetch', { url: 'https://example.com' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://example.com', statusCode: 200, truncated: true }),
  ])
  const restored = definition.stateSchema.parse(JSON.parse(JSON.stringify(state)))
  assert.deepEqual(definition.wire.view(restored), definition.wire.view(state))
  assert.throws(() => definition.stateSchema.parse({ entries: 'nope', pending: {} }))
  assert.throws(() => definition.stateSchema.parse({ entries: [{}], pending: {} }))
})

test('a run writes one report section from the prompt and the final answer', () => {
  const view = viewOf([
    turnStartEvent(0, 1),
    userEvent(1, 'ソフトウェアファクトリーを調べて批判して'),
    injectedEvent(2, 'Current runtime context...'),
    callEvent(3, 'c1', 'web_fetch', { url: 'https://en.wikipedia.org/wiki/Software_factory' }),
    resultEvent(4, 'c1', TEXT, { url: 'https://en.wikipedia.org/wiki/Software_factory', statusCode: 200, truncated: false }),
    assistantEvent(5, 1, 1, '調べています。'),
    assistantEvent(6, 1, 2, '## 結論\n\n本来の意味は…'),
    turnEndEvent(7),
  ])
  assert.equal(view.sections.length, 1)
  const section = view.sections[0]
  assert.equal(section.turn, 1)
  assert.equal(section.topic, 'ソフトウェアファクトリーを調べて批判して')
  assert.equal(section.report, '## 結論\n\n本来の意味は…')
  // The activity of that turn travels with the section.
  assert.equal(section.entries.length, 1)
  assert.equal(section.entries[0].kind, 'fetch')
})

test('injected context never becomes the report topic', () => {
  const view = viewOf([
    turnStartEvent(0, 1),
    injectedEvent(1, 'Current runtime context...'),
    assistantEvent(2, 1, 1, 'An answer'),
  ])
  assert.equal(view.sections.length, 0)
})

test('a turn with a prompt but no answer yet contributes no section', () => {
  const view = viewOf([turnStartEvent(0, 1), userEvent(1, 'Do the thing')])
  assert.equal(view.sections.length, 0)
})

test('a later turn keeps its own topic, answer and activity', () => {
  const view = viewOf([
    turnStartEvent(0, 1),
    userEvent(1, 'first'),
    assistantEvent(2, 1, 1, 'answer one'),
    turnEndEvent(3),
    turnStartEvent(4, 2),
    userEvent(5, 'second'),
    callEvent(6, 'c2', 'web_fetch', { url: 'https://example.com/b' }, 1_000, 2),
    resultEvent(7, 'c2', TEXT, { url: 'https://example.com/b', statusCode: 200, truncated: false }),
    assistantEvent(8, 2, 1, 'answer two'),
  ])
  assert.deepEqual(view.sections.map(section => section.topic), ['first', 'second'])
  assert.deepEqual(view.sections.map(section => section.report), ['answer one', 'answer two'])
  assert.equal(view.sections[0].entries.length, 0)
  assert.equal(view.sections[1].entries.length, 1)
})

test('an older checkpoint is refolded rather than trusted', () => {
  // The registry compares `stateVersion`; a stale row must not reach this schema.
  assert.equal(definition.stateVersion, 6)
})

test('a local Firecrawl search becomes a search entry with its sources', () => {
  // `firecrawl_search` publishes the same meta shape as `web_search`.
  const view = viewOf([
    callEvent(1, 'c1', 'firecrawl_search', { query: 'deepseek harness', limit: 2 }),
    resultEvent(2, 'c1', TEXT, {
      sources: [
        { url: 'https://example.com/a', title: 'A', snippet: 'first' },
        { url: 'https://example.com/b', title: 'B' },
      ],
      truncated: false,
    }),
  ])
  assert.equal(view.entries.length, 1)
  const entry = view.entries[0]
  assert.equal(entry.kind, 'search')
  assert.deepEqual(entry.queries, ['deepseek harness'])
  assert.deepEqual(entry.sources, [
    { url: 'https://example.com/a', title: 'A', snippet: 'first' },
    { url: 'https://example.com/b', title: 'B' },
  ])
  assert.equal(entry.truncated, false)
})

test('a local Firecrawl scrape becomes a fetch entry with its final URL and status', () => {
  // `firecrawl_scrape` publishes the same meta shape as `web_fetch`.
  const view = viewOf([
    callEvent(1, 'c1', 'firecrawl_scrape', { url: 'https://example.com/start' }),
    resultEvent(2, 'c1', TEXT, { url: 'https://example.com/final', statusCode: 200, truncated: true }),
  ])
  assert.equal(view.entries.length, 1)
  const entry = view.entries[0]
  assert.equal(entry.kind, 'fetch')
  assert.deepEqual(entry.queries, ['https://example.com/start'])
  assert.deepEqual(entry.sources, [{ url: 'https://example.com/final', status: 200 }])
  assert.equal(entry.truncated, true)
})

test('a failed local Firecrawl call is recorded with its error code', () => {
  const view = viewOf([
    callEvent(1, 'c1', 'firecrawl_search', { query: 'deepseek harness' }),
    failedResultEvent(2, 'c1', 'FIRECRAWL_UNAVAILABLE'),
  ])
  assert.equal(view.entries.length, 1)
  assert.equal(view.entries[0].kind, 'search')
  assert.equal(view.entries[0].error, 'FIRECRAWL_UNAVAILABLE')
})

test('a local Firecrawl call still waiting keeps its pending count', () => {
  const running = foldAll([callEvent(1, 'c1', 'firecrawl_scrape', { url: 'https://example.com' })])
  assert.equal(definition.wire.view(running).pending, 1)
  const settled = definition.apply(running, resultEvent(2, 'c1', TEXT, {
    url: 'https://example.com', statusCode: 200, truncated: false,
  }))
  assert.equal(definition.wire.view(settled).pending, 0)
  assert.equal(definition.wire.view(settled).entries.length, 1)
})

test('a report becomes a document with its own title, outline and citations', () => {
  const markdown = '## 本来の意味\n\n本文（[Wikipedia](https://en.wikipedia.org/wiki/A)）。\n\n### 補足\n\n詳細は[別記事](https://example.com/b)と[同じ記事](https://en.wikipedia.org/wiki/A)。\n\n```\n## これは見出しではない\n```\n'
  const view = viewOf([
    turnStartEvent(0, 1),
    userEvent(1, '調べて'),
    assistantEvent(2, 1, 1, markdown, 1_700_000_000_000),
  ])
  const section = view.sections[0]
  assert.equal(section.document.title, '本来の意味')
  assert.deepEqual(section.document.headings.map(h => h.text), ['本来の意味', '補足'])
  // Fenced code never contributes an outline entry.
  assert.equal(section.document.headings.length, 2)
  // Citations are de-duplicated in first-citation order.
  assert.deepEqual(section.document.citations.map(c => c.url), [
    'https://en.wikipedia.org/wiki/A',
    'https://example.com/b',
  ])
  assert.equal(section.document.citations[0].title, 'Wikipedia')
  // The answer's own time is the dateline.
  assert.equal(section.at, 1_700_000_000_000)
})

test('a report with no heading falls back to the prompt as its title', () => {
  const view = viewOf([
    turnStartEvent(0, 1),
    userEvent(1, '調べて'),
    assistantEvent(2, 1, 1, '見出しのない本文です。'),
  ])
  assert.equal(view.sections[0].document.title, '調べて')
  assert.deepEqual(view.sections[0].document.headings, [])
})

test('a chart source counts as a citation once across the data and prose', () => {
  const report = '~~~wsr-report\n{"template":"bar","sources":[{"label":"Standard","url":"https://example.org/doc"}]}\n~~~\nSee [more](https://example.org/doc).'
  const view = viewOf([turnStartEvent(0,1), userEvent(1,'Compare'), assistantEvent(2,1,1,report)])
  assert.deepEqual(view.sections[0].document.citations, [{url:'https://example.org/doc',title:'Standard'}])
})
