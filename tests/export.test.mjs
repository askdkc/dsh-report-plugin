import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const client = readFileSync(new URL('../report-client.js', import.meta.url), 'utf8')

function exportChat(sections, language = 'en', format = 'html') {
  const context = vm.createContext({
    sections, language, format, URL,
    document: { documentElement: { lang: language } },
    window: { __ModuleLoader__: { load() {} } },
  })
  vm.runInContext(client, context)
  return vm.runInContext(`(format === 'md' ? buildMarkdown : buildDocument)(
    { sections, sites: [], sources: 0 },
    (key, vars = {}) => ({ en, ja, zh }[language][key]).replace(/[{](\\w+)[}]/g, (_, name) => vars[name]),
    language)`, context, { timeout: 1000 })
}

test('the standalone chat pairs each literal prompt with its full formatted reply in turn order', () => {
  const html = exportChat([
    { topic: 'Why <now>?', report: 'First paragraph.\n\n## Timing\n\nSee [source](https://example.com/a).',
      document: { title: 'Timing', headings: [{ level: 2, text: 'Timing' }] } },
    { topic: 'Next question?', report: 'A plain reply.' },
  ])
  const body = html.slice(html.indexOf('<body>'))
  assert.match(body, /You[\s\S]+Why &lt;now&gt;\?[\s\S]+Assistant[\s\S]+First paragraph\.[\s\S]+<h\d(?: id="[^"]+")?>Timing<\/h\d>[\s\S]+ref-1-1[\s\S]+Next question\?[\s\S]+A plain reply\./)
  assert.equal(body.split('Next question?').length - 1, 1)
})

test('ordinary pipe-prefixed lines render alongside tables and fenced code', () => {
  const html = exportChat([{ topic: '表を表示', report: '| ordinary text\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```html\n<b>\n```' }], 'ja')
  assert.match(html, /あなた[\s\S]+アシスタント[\s\S]+\| ordinary text[\s\S]+<table>[\s\S]+&lt;b&gt;/)
})

test('link labels keep inline formatting and references keep the original URL', () => {
  const url = 'https://example.com/**guide**?page=1&lang=en'
  const html = exportChat([{ topic: '引用', report: '[`Guide`](' + url + ') and [**again**](' + url + ')' }], 'zh')
  const body = html.slice(html.indexOf('<body>'))
  assert.match(body, /你[\s\S]+助手/)
  assert.ok(body.includes('href="https://example.com/**guide**?page=1&amp;lang=en"'))
  assert.match(body, /<code>Guide<\/code><sup>1<\/sup>/)
  assert.match(body, /<strong>again<\/strong><sup>1<\/sup>/)
  assert.equal(body.match(/id="ref-1-/g)?.length, 1)
})

test('source details keep citation titles with their destinations outside the report header', () => {
  const html = exportChat([{ topic: '比較してください', report: '## 最近の使い方\n\n- **通信**: [解説 A](https://example.org/a)\n- **交通**: [解説 B](https://example.org/b)\n\n> 観察と推論を区別する。\n\n---\n\n次の節。' }], 'ja')
  const body = html.slice(html.indexOf('<body>'))
  assert.match(body, /<details class="wsr_sources"[\s\S]+<summary>[\s\S]+<li id="ref-1-1">[\s\S]+解説 A[\s\S]+example\.org/)
  assert.match(body, /<blockquote><p>観察と推論を区別する。<\/p><\/blockquote>/)
  assert.match(body, /<hr\s*\/?\s*>/)
})

test('an outline link jumps to the corresponding heading even with identical headings in another turn', () => {
  const section = { topic: 'Compare', report: '## First\n\n### Details', document: { headings: [{ level: 2, text: 'First' }, { level: 3, text: 'Details' }] } }
  const html = exportChat([section, section])
  for (const turn of [1, 2]) {
    for (const heading of [1, 2]) {
      const id = `section-${turn}-${heading}`
      assert.ok(html.includes(`href="#${id}"`))
      assert.equal(html.split(`id="${id}"`).length - 1, 1)
    }
  }
})

test('Markdown download preserves the original reply and includes consulted sources', () => {
  const reply = '## Notes\n\n- **bold** and *italic*\n  - nested\n\n```js\nlet value = 1\n```'
  const md = exportChat([{ topic: 'Question?\nNext line?', report: reply, entries: [
    { sources: [{ url: 'https://example.org/sample', title: 'Example' }] },
  ] }], 'en', 'md')
  assert.ok(md.startsWith('# Web activity report'))
  assert.ok(md.includes('> Question?\n> Next line?'))
  assert.ok(md.includes(reply))
  assert.ok(md.includes('https://example.org/sample'))
})

test('emphasis and strikethrough are typeset outside code in HTML and print', () => {
  const html = exportChat([{ topic: 'Style', report: '*one* and ~~two~~ and `*literal*`' }])
  assert.match(html, /<em>one<\/em> and <del>two<\/del> and <code>\*literal\*<\/code>/)
})

test('the example renders a workflow and a live wait estimate', () => {
  const report = readFileSync(new URL('../examples/feedback-loop.md', import.meta.url), 'utf8')
  const html = exportChat([{ topic: '開発速度', report }], 'ja')
  assert.match(html, /class="wsr_flow"/)
  assert.match(html, /type="range"/)
  assert.match(html, />16\.7<\/span>分/)
  assert.match(html, />66\.7<\/span>時間/)
  assert.ok(exportChat([{ topic: 'Example', report }], 'en', 'md').includes(report.trim()))
})

test('incomplete or invalid widgets stay readable and diagram labels are escaped', () => {
  const invalid = '```wsr-wait\n{"checks":-1,"seconds":5,"days":240}\n```'
  const open = '```wsr-wait\n{"checks":200,"seconds":5,"days":240}'
  const diagram = '```wsr-workflow\n[{"label":"<b>row</b>","steps":["<step>"]}]\n```'
  const html = exportChat([{ topic: 'Examples', report: [invalid, diagram, open].join('\n\n') }])
  assert.doesNotMatch(html.slice(0, html.indexOf('</main>')), /<input[^>]+type="range"/)
  assert.match(html, /<strong>&lt;b&gt;row&lt;\/b&gt;<\/strong>/)
  assert.match(html, /<li>&lt;step&gt;<\/li>/)
  assert.equal(html.match(/data-language="wsr-wait"/g).length, 2)
})

test('print uses the first topic as its title and groups each heading with its content', () => {
  const html = exportChat([
    { topic: 'PHP & Go', report: 'Refresh or restart.\n\n## Exceptions\n\n- One\n- Two\n\n## Checks\n\nRun tests.' },
    { topic: 'Follow-up', report: 'Another answer.' },
  ])
  assert.ok(html.includes('<title>PHP &amp; Go</title>'))
  assert.match(html, /<h1 class="bubble" dir="auto">PHP &amp; Go<\/h1>/)
  assert.match(html, /<h2 class="bubble" dir="auto">Follow-up<\/h2>/)
  assert.match(html, /<section class="report-group"><h2[^>]*>Exceptions<\/h2>\s*<ul><li>One<\/li><li>Two<\/li><\/ul><\/section>/)
})

test('the bundled visual skill example exports an offline chart and preserves its source in Markdown', () => {
  const skill = readFileSync(new URL('../skills/dsh-report-visuals/SKILL.md', import.meta.url), 'utf8')
  const report = skill.match(/```wsr-report\n[^]*?\n```/u)[0]
  const sections = [{ topic: 'Monthly cost', report }]
  const html = exportChat(sections)
  assert.ok(html.includes('<wsr-interactive-report data-report="'))
  assert.ok(html.includes('<script>(function installReportElement()'))
  assert.ok(exportChat(sections, 'en', 'md').includes(report))
})

test('code-only exports stay readable without embedding the chart runtime', () => {
  const html = exportChat([{topic:'Example',report:'```python\nprint("hello")\n```'}])
  assert.ok(html.includes('<code data-language="python">print(&quot;hello&quot;)</code>'))
  assert.ok(!html.includes('<script>(function installReportElement()'))
})
