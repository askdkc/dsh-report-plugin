/**
 * Browser half of the web-search report bundle.
 *
 * A right-Sidebar screen renders the current Session's `web_search` results as
 * one readable report, and exports the same report as a standalone HTML file.
 * The values come from the Host projection registered by `../index.js`; this
 * module owns layout, labels, the empty and failure states, and the export.
 *
 * The bundle is plain JavaScript with no build step, so its styles are handed to
 * the renderer as stylesheet metadata beside the factory, in the form a compiled
 * package emits.
 */

/** Locale namespace owned by this plugin. */
const NS = 'webSearchReport'

// The client registers the bundled renderer once; exports can then typeset code statically.
let syntax

/** Projection key the Host registers and this screen reads. */
const KEY = 'webSearchReport'

/** Right-Sidebar page kind; also the key of the tab body and title registrations. */
const KIND = 'webSearchReport'

/** This implementation's identity in the tab system and in both keyed seats. */
const TAB_ID = '@local/web-search-report'

/** Session-header control id that opens the screen. */
const HEADER_ID = 'web-search-report'

/** Sources shown per search before the reader expands it. */
const COLLAPSED_SOURCES = 4

/** One heading id per mounted screen, so its section is labelled without a global id clash. */
let screenSeq = 0
const nextScreenId = () => {
  screenSeq += 1
  return `wsr-screen-${screenSeq}`
}

/**
 * Style class names. Prefix keeps them distinct from the host's global sheets.
 */
const cls = {
  root: 'wsr_root',
  header: 'wsr_header',
  heading: 'wsr_heading',
  title: 'wsr_title',
  summary: 'wsr_summary',
  toolbar: 'wsr_toolbar',
  export: 'wsr_export',
  notice: 'wsr_notice',
  failureNotice: 'wsr_failureNotice',
  list: 'wsr_list',
  card: 'wsr_card',
  cardHead: 'wsr_cardHead',
  prompt: 'wsr_prompt',
  bubble: 'wsr_bubble',
  speaker: 'wsr_speaker',
  assistant: 'wsr_assistant',
  meta: 'wsr_meta',
  readButton: 'wsr_readButton',
  reader: 'wsr_reader',
  readerBar: 'wsr_readerBar',
  readerIndex: 'wsr_readerIndex',
  readerClose: 'wsr_readerClose',
  readerPage: 'wsr_readerPage',
  readerMeta: 'wsr_readerMeta',
  readerProse: 'wsr_readerProse',
  prose: 'wsr_prose',
  sourceLink: 'wsr_sourceLink',
  sourceMeta: 'wsr_sourceMeta',
  snippet: 'wsr_snippet',
  note: 'wsr_note',
  empty: 'wsr_empty',
  emptyTitle: 'wsr_emptyTitle',
  emptyBody: 'wsr_emptyBody',
  emptyHint: 'wsr_emptyHint',
  chip: 'wsr_chip',
  chipCount: 'wsr_chipCount',
  headerButton: 'wsr_headerButton',
  headerGlyph: 'wsr_headerGlyph',
  headerCount: 'wsr_headerCount',
  headerNotice: 'wsr_headerNotice',
  sites: 'wsr_sites',
  site: 'wsr_site',
  pending: 'wsr_pending',
  pendingMark: 'wsr_pendingMark',
}

/* Applied to the host's semantic Markdown and to the standalone answer. */
const ANSWER_STYLE = `
.wsr_flow, .wsr_wait { border: 1px solid var(--wsr-line); border-radius: 1em; padding: 1em; margin-block: 1.4em; break-inside: avoid; container-type: inline-size; }
.wsr_flow > div + div, .wsr_totals { border-top: 1px solid var(--wsr-line); margin-top: 1em; padding-top: 1em; }
.wsr_answer .wsr_flow ol { display: flex; list-style: none; padding: 0; gap: 1.4em; margin: .65em 0 0; }
.wsr_answer .wsr_flow li { position: relative; flex: 1 1 0; min-width: 0; background: var(--wsr-soft); border: 1px solid transparent; border-radius: .55em; text-align: center; padding: .45em; margin: 0; }
.wsr_flow li + li::before { content: '→'; position: absolute; right: 100%; width: 1.4em; }
.wsr_answer .wsr_flow .wsr_highlight { border-color: #38936a; background: transparent; }
.wsr_answer .wsr_flow > div:nth-child(2n) .wsr_highlight { border-color: #be791e; }
.wsr_wait label { display: block; margin-top: 1em; }
.wsr_wait label span { float: right; }
.wsr_wait input { display: block; width: 100%; margin: .3em 0 0; min-height: 28px; accent-color: var(--wsr-ink); }
.wsr_totals { display: flex; flex-wrap: wrap; gap: .8em; }
.wsr_totals > div { flex: 1 1 10em; }
.wsr_totals output { display: block; font-size: 1.8em; font-weight: 650; font-variant-numeric: tabular-nums; }
@container (max-width: 23em) {
  .wsr_answer .wsr_flow ol { flex-direction: column; gap: 1.3em; }
  .wsr_flow li + li::before { content: '↓'; right: calc(50% - .7em); bottom: 100%; line-height: 1.3; }
}
@media print { .wsr_wait input { display: none; } }
.wsr_answer { min-width: 0; max-inline-size: 70ch; margin-inline: auto; overflow-wrap: anywhere; }
.wsr_answer:is(:lang(ja), :lang(zh)) { max-inline-size: 40em; line-break: strict; }
.wsr_answer, .wsr_answer > div:first-child {
  color: var(--wsr-ink);
  font: 400 1rem/1.8 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", sans-serif;
}
.wsr_answer :is(h1,h2,h3,h4,h5,h6) { color: var(--wsr-ink); font-family: inherit; text-wrap: pretty; }
.wsr_answer :is(h1,h2) { margin: 1.7em 0 .65em; font-size: 1.5em; font-weight: 700; line-height: 1.35; letter-spacing: -.025em; }
.wsr_answer :is(h3,h4) { margin: 1.45em 0 .5em; font-size: 1.16em; font-weight: 650; line-height: 1.45; }
.wsr_answer > :is(h1,h2):first-child, .wsr_answer > div > :is(h1,h2):first-child { margin-top: 0; }
.wsr_answer :is(p,ul,ol) { margin-block: .9em; }
.wsr_answer :is(ul,ol) { padding-inline-start: 1.55em; }
.wsr_answer li + li { margin-top: .5em; }
.wsr_answer strong { font-weight: 650; }
.wsr_answer blockquote { margin: 1.25em 0; padding: .25em 1.05em; border: 0; border-inline-start: 3px solid var(--wsr-line); color: var(--wsr-secondary); }
.wsr_answer blockquote p { margin: .25em 0; }
.wsr_answer hr { margin: 2em 0; border: 0; height: 1px; background: var(--wsr-line); }
/* Give each cited example the full reading measure, in the author's order. */
.wsr_answer ul:has(> li > strong:first-child):has(> li a[target="_blank"]) {
  margin-block: 1.1em; padding-inline-start: 1.45em;
}
.wsr_answer ul:has(> li > strong:first-child):has(> li a[target="_blank"]) > li + li { margin-block-start: .8em; }
.wsr_answer a[target="_blank"]:not(:has(img)) {
  display: inline; margin-inline: .1em; padding: .18em .6em; border: 0; border-radius: 1em;
  background: var(--wsr-soft); color: var(--wsr-secondary);
  font: inherit; font-size: .9em; font-weight: 520; text-decoration: none;
  box-decoration-break: clone; -webkit-box-decoration-break: clone;
}
.wsr_answer a sup { font-size: .82em; }
.wsr_answer a[target="_blank"] > svg { display: none; }
.wsr_answer a[target="_blank"]:hover { color: var(--wsr-ink); text-decoration: underline; text-underline-offset: .15em; }
.wsr_answer a:focus-visible, .wsr_sources :is(a,summary):focus-visible { outline: 2px solid var(--wsr-edge); outline-offset: 2px; }
.wsr_sources { margin-block: 1.2em; color: var(--wsr-ink); }
.wsr_sources > summary { display: list-item; width: fit-content; cursor: pointer; padding: .4em .85em;
  border: 1px solid var(--wsr-line); border-radius: 999px; font: 600 13px/1.5 system-ui, sans-serif; }
.wsr_sources[open] > summary { background: var(--wsr-soft); }
.wsr_sources > ol { margin: .7em 0 0; padding: 0; list-style-position: inside; }
.wsr_sources > ol > li { margin: 0; padding: .6em .2em; border-bottom: 1px solid var(--wsr-line); font-size: 14px; }
.wsr_sources li::marker { font-size: .84em; color: var(--wsr-secondary); }
.wsr_sources li a { color: var(--wsr-ink); font-weight: 600; text-decoration: none; overflow-wrap: anywhere; }
.wsr_sources li a:hover { text-decoration: underline; }
.wsr_sources li small { display: block; color: var(--wsr-secondary); font-size: 12px; overflow-wrap: anywhere; }
.wsr_sources li p { margin: .25em 0 0; font-size: 13px; overflow-wrap: anywhere; }
`

/** Shared by the sidebar controls and the standalone document actions. */
const crystalControls = (controls, buttons) => `
@media screen and (forced-colors: none) {
  ${controls} {
    color: var(--wsr-ink);
    border: 1px solid color-mix(in srgb, var(--wsr-ink) 26%, transparent);
    background: linear-gradient(166deg, #ffffff54, transparent 44%, #a9c4cd24 78%, #ffffff48), var(--wsr-soft);
    box-shadow: inset 0 1px 1px #ffffffa6, inset 0 -2px 2px #78899133, 0 2px 4px #172a3814;
  }
  ${buttons}:active:not(:disabled) {
    box-shadow: inset 0 1px 3px #172a3833;
  }
}
`

/** The screen's stylesheet: host theme tokens only, no literal palette values. */
const STYLESHEET = `
.${cls.root}, .${cls.reader} {
  --wsr-ink: var(--dsw-alias-label-primary); --wsr-secondary: var(--dsw-alias-label-secondary);
  --wsr-soft: var(--dsw-alias-interactive-bg-hover); --wsr-line: var(--dsw-alias-border-l2);
  --wsr-edge: var(--dsw-alias-label-secondary);
}
${ANSWER_STYLE}
.wsr_outlineMenu { width: 7.4em; max-width: 100%; height: 30px; border: 1px solid var(--wsr-line); border-radius: 999px; padding-inline: 9px; color: var(--wsr-ink); background: var(--dsw-alias-bg-base); cursor: pointer; font: 500 12px/1.4 system-ui, sans-serif; }
.wsr_outlineMenu:focus-visible { outline: 2px solid var(--wsr-edge); outline-offset: 2px; }
.${cls.readerBar} .wsr_outlineMenu { margin-inline-start: auto; }
.${cls.root} { display: flex; flex-direction: column; box-sizing: border-box; height: 100%; min-height: 0; color: var(--dsw-alias-label-primary); }
.${cls.header} { display: flex; flex-wrap: wrap; flex: 0 0 auto; gap: 8px; align-items: center; box-sizing: border-box; min-height: 56px; padding: 8px 18px; border-bottom: 0.5px solid var(--dsw-alias-border-l3); }
.${cls.heading} { display: flex; flex: 0 1 auto; gap: 8px; align-items: baseline; min-width: 0; overflow: hidden; }
.${cls.title} { flex: none; margin: 0; font-size: 13px; font-weight: 600; line-height: 20px; }
.${cls.summary} { min-width: 0; margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${cls.toolbar} { margin-inline-start: auto; display: flex; flex: none; gap: 8px; align-items: center; }
.${cls.export} { box-sizing: border-box; min-height: 32px; padding: 4px 13px; border: 0; border-radius: 999px; background: var(--wsr-ink); color: var(--dsw-alias-bg-base); cursor: pointer; font: 600 12px/1.5 system-ui, sans-serif; }
.${cls.export}:disabled { opacity: .5; cursor: default; }
@media (hover: hover) { .${cls.export}:hover:not(:disabled) { opacity: .83; } }
.${cls.export}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.${cls.notice} { flex: 0 0 auto; max-width: 40%; margin: 0; color: var(--dsw-alias-state-success-primary); font-size: 12px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${cls.failureNotice} { flex: 0 0 auto; max-width: 40%; margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${cls.list} { display: flex; flex: 1 1 auto; flex-direction: column; gap: 16px; min-height: 0; padding: 16px clamp(14px, 4%, 32px) 40px; overflow: auto; }
.${cls.heading} { display: flex; flex: 1 1 auto; flex-direction: column; gap: 2px; min-width: 0; }
.${cls.meta} { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; }
.${cls.prompt} { width: fit-content; max-width: 84%; margin: 0 0 32px auto; }
.${cls.speaker} { margin: 0 4px 4px; text-align: end; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 600; }
.${cls.bubble} { margin: 0; padding: .72em 1.1em; border-radius: 1.35em; background: var(--dsw-alias-interactive-bg-hover); line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.${cls.assistant} > svg { box-sizing: content-box; padding: 6px; border-radius: 50%; background: var(--wsr-ink); color: var(--dsw-alias-bg-base); }
.${cls.assistant} { display: flex; align-items: center; gap: 8px; color: var(--dsw-alias-label-primary); font-size: 13px; }
.${cls.cardHead} > .${cls.heading} { align-items: flex-start; }
${crystalControls(`.${cls.export}, .wsr_outlineMenu, .wsr_sources > summary`, `.${cls.export}`)}
/* The reader: a document at reading width, over the whole window. */
.${cls.reader} { position: fixed; inset: 0; z-index: 40; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); }
.${cls.readerBar} { display: flex; flex: 0 0 auto; gap: 8px; align-items: center; justify-content: space-between; box-sizing: border-box; height: 44px; padding: 0 12px 0 20px; border-bottom: 0.5px solid var(--dsw-alias-border-l3); }
.${cls.readerIndex} { color: var(--dsw-alias-label-tertiary); font-size: 12px; font-variant-numeric: tabular-nums; }
.${cls.readerClose} { width: 32px; height: 32px; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font: inherit; font-size: 20px; line-height: 1; }
@media (hover: hover) { .${cls.readerClose}:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); } }
.${cls.readerClose}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.${cls.readerPage} { flex: 1 1 auto; box-sizing: border-box; width: 100%; max-width: 760px; margin: 0 auto; padding: 40px 24px 96px; overflow-y: auto; }
.${cls.readerMeta} { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
/* Reading type, not interface type: this is the whole point of the reader. */
.${cls.readerProse} { margin-top: 16px; font-size: 16px; line-height: 1.75; overflow-wrap: anywhere; }
.${cls.readButton} { flex: none; align-self: flex-start; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-xs); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font: inherit; font-size: 11px; line-height: 20px; }
@media (hover: hover) { .${cls.readButton}:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); } }
.${cls.readButton}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
/* The Markdown wrapper supplies spacing within a turn. */
.${cls.prose} { margin-top: 16px; }
.${cls.card} { width: 100%; max-width: 720px; margin-inline: auto; box-sizing: border-box; min-width: 0; padding: 8px 0 24px; border-bottom: 0.5px solid var(--dsw-alias-border-l3); }
.${cls.cardHead} { display: flex; gap: 8px; align-items: baseline; }
.${cls.sourceLink} { color: var(--dsw-alias-link); font-size: 13px; font-weight: 500; line-height: 20px; text-decoration: none; overflow-wrap: anywhere; }
@media (hover: hover) { .${cls.sourceLink}:hover { text-decoration: underline; text-underline-offset: 3px; } }
.${cls.sourceLink}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.${cls.sourceMeta} { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; }
.${cls.snippet} { flex: 1 1 100%; margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; overflow-wrap: anywhere; }
.${cls.note} { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.${cls.empty} { display: flex; flex: 1 1 auto; flex-direction: column; gap: 6px; justify-content: center; padding: 24px; text-align: center; }
.${cls.emptyTitle} { margin: 0; font-size: 14px; font-weight: 600; line-height: 22px; }
.${cls.emptyBody} { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.${cls.emptyHint} { margin: 4px 0 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.${cls.chip} { display: inline-flex; gap: 6px; align-items: center; }
.${cls.chipCount} { padding: 0 6px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-interactive-bg-hover); font-size: 11px; font-variant-numeric: tabular-nums; line-height: 16px; }
.${cls.headerButton} { display: inline-flex; gap: 4px; align-items: center; box-sizing: border-box; height: 28px; padding: 0 6px; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; font: inherit; font-size: 13px; line-height: 20px; }
@media (hover: hover) { .${cls.headerButton}:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); } }
.${cls.headerButton}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.${cls.headerGlyph} { display: block; flex: none; }
.${cls.headerNotice} { max-width: 40%; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${cls.headerCount} { font-size: 11px; font-variant-numeric: tabular-nums; }
.${cls.sites} { color: var(--wsr-secondary); font-size: 12px; }
.${cls.sites} summary { cursor: pointer; }
.${cls.site} { display: inline-block; margin: 4px 4px 0 0; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: 999px; corner-shape: round; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; }
.${cls.pending} { display: flex; flex: 0 0 auto; gap: 8px; align-items: center; margin: 0; padding: 10px 16px; border-top: 0.5px solid var(--dsw-alias-border-l3); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.${cls.pendingMark} { width: 7px; height: 7px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-brand-primary); }
@media (prefers-reduced-motion: no-preference) {
  .${cls.pendingMark} { animation: wsr_pulse 1.4s ease-in-out infinite; }
}
@keyframes wsr_pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
`

const en = {
  'tab.title': 'Web activity report',
  'wait.title': 'Estimated additional wait',
  'wait.checks': 'Checks per day',
  'wait.seconds': 'Wait per check',
  'wait.times': ' checks',
  'wait.sec': ' s',
  'wait.daily': 'Daily wait',
  'wait.annual': 'Annual wait ({days} working days)',
  'wait.min': ' min',
  'wait.hr': ' h',
  'guide.title': 'Web activity report',
  'guide.description': 'Read what this Session searched, fetched and browsed as one report',
  'header.open': 'Open the web activity report',
  'header.openWithCount': 'Open the web activity report ({count} entries)',
  'report.empty.title': 'No web activity yet',
  'report.empty.body': 'Ask the agent to research something on the web, then come back: what it wrote and the pages it cited appear here as a report.',
  'report.empty.hint': 'Reopen this screen any time from the search icon in the Session header.',
  'report.summary': 'Reports ({reports}) · Pages ({pages})',
  'report.sources': 'Pages',
  'report.export': 'Export',
  'report.print': 'Print / Save PDF',
  'report.printOpened': 'Print view opened',
  'report.exportHint': 'Save the whole report as a standalone HTML file',
  'report.pending': '{count} web calls still running',
  'report.exported': 'Export started: check your downloads',
  'report.exportFailed': 'The report could not be exported',
  'report.openFailed': 'The report tab could not be opened',
  'report.openSource': 'Open {title} in a new tab',
  'report.published': 'Published {date}',
  'report.read': 'Read',
  'report.closeReader': 'Close the reader',
  'report.citations': '{count} citations',
  'report.pagesCited': '{count} pages fetched',
  'report.outline': 'Contents',
  'report.copy': 'Copy',
  'report.copied': 'Copied',
  'report.footnotes': 'Footnotes',
  'report.showActivity': 'Cited pages ({count})',
  'report.hideActivity': 'Hide cited pages',
  'report.sites': 'Sites:',
  'report.sourceCount': 'Sources ({count})',
  'report.user': 'You',
  'report.assistant': 'Assistant',
  'report.documentTitle': 'Web activity report',
}

const zh = {
  'tab.title': '网络活动报告',
  'wait.title': '额外等待时间估算',
  'wait.checks': '每天检查次数',
  'wait.seconds': '每次额外等待时间',
  'wait.times': '次',
  'wait.sec': '秒',
  'wait.daily': '每天等待时间',
  'wait.annual': '全年等待时间（{days} 个工作日）',
  'wait.min': '分钟',
  'wait.hr': '小时',
  'guide.title': '网络活动报告',
  'guide.description': '把本次会话的搜索、抓取与浏览器操作汇成一份报告来阅读',
  'header.open': '打开网络活动报告',
  'header.openWithCount': '打开网络活动报告（{count} 条）',
  'report.empty.title': '还没有网络活动',
  'report.empty.body': '让 agent 上网调研后再回来：它写下的正文和引用的页面会作为报告出现在这里。',
  'report.empty.hint': '随时可以从会话标题栏的搜索图标重新打开这个画面。',
  'report.summary': '报告 {reports} 份 · 引用页面 {pages} 个',
  'report.sources': '页面',
  'report.export': '导出',
  'report.print': '打印 / 保存 PDF',
  'report.printOpened': '已打开打印视图',
  'report.exportHint': '把整份报告保存为独立的 HTML 文件',
  'report.pending': '{count} 个网络调用正在运行',
  'report.exported': '已开始导出（请查看下载）',
  'report.exportFailed': '无法导出报告',
  'report.openFailed': '无法打开报告标签页',
  'report.openSource': '在新标签页打开 {title}',
  'report.published': '发布于 {date}',
  'report.read': '阅读',
  'report.closeReader': '关闭阅读视图',
  'report.citations': '引用 {count} 条',
  'report.pagesCited': '抓取 {count} 页',
  'report.outline': '目录',
  'report.copy': '复制',
  'report.copied': '已复制',
  'report.footnotes': '脚注',
  'report.showActivity': '引用页面（{count}）',
  'report.hideActivity': '收起引用页面',
  'report.sites': '站点：',
  'report.sourceCount': '来源（{count}）',
  'report.user': '你',
  'report.assistant': '助手',
  'report.documentTitle': '网络活动报告',
}

const ja = {
  'tab.title': 'ウェブ活動レポート',
  'wait.title': 'コンパイルによる追加待ち時間の試算',
  'wait.checks': '1日の動作確認回数',
  'wait.seconds': '1回あたりの追加待ち時間',
  'wait.times': '回',
  'wait.sec': '秒',
  'wait.daily': '1日の待ち時間',
  'wait.annual': '年間の待ち時間（{days}日稼働）',
  'wait.min': '分',
  'wait.hr': '時間',
  'guide.title': 'ウェブ活動レポート',
  'guide.description': 'このセッションの検索・取得・ブラウザ操作をまとめて読む',
  'header.open': 'ウェブ活動レポートを開く',
  'header.openWithCount': 'ウェブ活動レポートを開く（{count} 件）',
  'report.empty.title': 'まだウェブ活動がありません',
  'report.empty.body': 'エージェントにウェブでの調査を頼んでから戻ってください。書いた本文と参照したページがここにレポートとして並びます。',
  'report.empty.hint': 'セッションヘッダーの検索アイコンからいつでも開き直せます。',
  'report.summary': 'レポート {reports} 件・参照ページ {pages} 件',
  'report.sources': 'ページ',
  'report.export': '書き出す',
  'report.print': '印刷 / PDF に保存',
  'report.printOpened': '印刷画面を開きました',
  'report.exportHint': 'レポート全体を単体の HTML ファイルとして保存します',
  'report.pending': '{count} 件のウェブ呼び出しが実行中です',
  'report.exported': '書き出しを開始しました（ダウンロードを確認してください）',
  'report.exportFailed': 'レポートを書き出せませんでした',
  'report.openFailed': 'レポートのタブを開けませんでした',
  'report.openSource': '{title} を新しいタブで開く',
  'report.published': '公開 {date}',
  'report.read': '読む',
  'report.closeReader': '読書画面を閉じる',
  'report.citations': '引用 {count} 件',
  'report.pagesCited': '取得 {count} ページ',
  'report.outline': '目次',
  'report.copy': 'コピー',
  'report.copied': 'コピーしました',
  'report.footnotes': '脚注',
  'report.showActivity': '参照ページ（{count}）',
  'report.hideActivity': '参照ページを閉じる',
  'report.sites': 'サイト:',
  'report.sourceCount': '出典・参照ページ（{count}）',
  'report.user': 'あなた',
  'report.assistant': 'アシスタント',
  'report.documentTitle': 'ウェブ活動レポート',
}

/** Read the Host report value, tolerating its absence before the first frame. */
function readReport(value) {
  const sections = typeof value === 'object' && value !== null && Array.isArray(value.sections) ? value.sections : []
  const entries = typeof value === 'object' && value !== null && Array.isArray(value.entries) ? value.entries : []
  const pending = typeof value === 'object' && value !== null && typeof value.pending === 'number' ? value.pending : 0
  const sites = typeof value === 'object' && value !== null && Array.isArray(value.sites) ? value.sites : []
  // Distinct pages across every report, which is what the summary counts.
  const pages = new Set()
  for (const entry of entries) {
    for (const source of Array.isArray(entry.sources) ? entry.sources : []) {
      if (typeof source.url === 'string') pages.add(source.url)
    }
  }
  for (const section of sections) {
    for (const source of section.document?.citations ?? []) pages.add(source.url)
  }
  return { sections, entries, pending, sites, sources: pages.size }
}

/** Human-readable host name for a source URL. */
function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./u, '')
  } catch {
    return url
  }
}

/** Display label of one source: its title, else its host. */
function labelOf(source) {
  return typeof source.title === 'string' && source.title.length > 0 ? source.title : hostOf(source.url)
}

/** Escape text for the standalone HTML document. */
function escapeHtml(text) {
  return String(text)
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
}

// Only complete, top-level widget fences are interpreted. Keep surrounding
// Markdown together for the host renderer, including ordinary code examples.
function reportParts(markdown, t) {
  const parts = []
  const fences = /^ {0,3}(`{3,}|~{3,})([^\n]*)\n/gm
  let start = 0
  for (let open; (open = fences.exec(markdown));) {
    const marker = open[1]
    const close = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*\\r?$', 'gm')
    close.lastIndex = fences.lastIndex
    const end = close.exec(markdown)
    if (!end) break
    const language = open[2].trim()
    if (language === 'wsr-report' || language === 'wsr-workflow' || language === 'wsr-wait') {
      const html = widgetHtml(language, markdown.slice(fences.lastIndex, end.index), t)
      if (html) {
        if (start < open.index) parts.push({ text: markdown.slice(start, open.index) })
        parts.push({ html })
        start = close.lastIndex
      }
    }
    fences.lastIndex = close.lastIndex
  }
  if (!parts.length || start < markdown.length) parts.push({ text: markdown.slice(start) })
  return parts
}

function waitTotals(checks, seconds, days) {
  const dailySeconds = checks * seconds
  return [(dailySeconds / 60).toFixed(1), (dailySeconds * days / 3600).toFixed(1)]
}

function updateWait(event) {
  const field = event.target
  const card = field.closest('.wsr_wait')
  if (!card || field.type !== 'range') return
  const [checks, seconds] = card.querySelectorAll('input')
  field.closest('label').querySelector('b').textContent = field.value
  const totals = waitTotals(checks.value, seconds.value, card.dataset.days)
  card.querySelectorAll('output span').forEach((value, index) => { value.textContent = totals[index] })
}

function widgetHtml(language, source, t) {
  let data
  try { data = JSON.parse(source) } catch { return null }
  if (language === 'wsr-report') {
    return `<wsr-interactive-report data-report="${escapeHtml(source)}"></wsr-interactive-report>`
  }
  if (language === 'wsr-workflow') {
    if (!Array.isArray(data) || !data.length || !data.every(row =>
      typeof row?.label === 'string' && Array.isArray(row.steps) && row.steps.length &&
      row.steps.every(step => typeof step === 'string'))) return null
    return '<div class="wsr_flow">' + data.map(row =>
      `<div><strong>${escapeHtml(row.label)}</strong><ol>${row.steps.map((step, i) =>
        `<li${row.highlight === i + 1 ? ' class="wsr_highlight"' : ''}>${escapeHtml(step)}</li>`).join('')}</ol></div>`).join('') + '</div>'
  }
  const valid = (value, max) => Number.isInteger(value) && value >= 0 && value <= max
  if (!data || !valid(data.checks, 500) || !valid(data.seconds, 60) || !valid(data.days, 366)) return null
  const label = key => escapeHtml(t('wait.' + key, { days: String(data.days) }))
  const slider = (key, value, max, unit) =>
    `<label>${label(key)}<span><b>${value}</b>${label(unit)}</span><input type="range" min="0" max="${max}" value="${value}"></label>`
  const [daily, annual] = waitTotals(data.checks, data.seconds, data.days)
  return `<div class="wsr_wait" data-days="${data.days}"><strong>${label('title')}</strong>
    ${slider('checks', data.checks, 500, 'times')}${slider('seconds', data.seconds, 60, 'sec')}
    <div class="wsr_totals"><div>${label('daily')}<output><span>${daily}</span>${label('min')}</output></div>
    <div>${label('annual')}<output><span>${annual}</span>${label('hr')}</output></div></div></div>`
}

/**
 * The inline Markdown the agent actually writes, as HTML.
 *
 * The exported document has no renderer of its own: the host's Markdown
 * component needs React, which the standalone file does not carry. This covers
 * the constructs the reports in this machine's session logs use — code spans,
 * bold, links, and autolinks — and escapes everything else, so unsupported
 * syntax degrades to visible text rather than to broken markup.
 * @param {string} text - one line or run of inline Markdown.
 * @returns {string} escaped HTML with those constructs applied.
 */
/** Citation numbers shared by one document's inline marks and its reference list. */
let citationNumbers = new Map()
let citationCount = 0

/** Start a fresh citation numbering for one rendered document. */
function resetCitations() {
  citationNumbers = new Map()
  citationCount = 0
}

function inlineHtml(text) {
  const fragments = []
  // Protect generated markup while applying bold to the surrounding prose.
  const marked = String(text).replace(/\u0000/gu, '\ufffd').replace(
    /`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)/gu,
    (_match, code, label, href) => {
      let fragment
      if (code !== undefined) {
        fragment = `<code>${escapeHtml(code)}</code>`
      } else {
        const safe = safeHref(href)
        fragment = inlineHtml(label)
        if (safe !== undefined) {
          if (!citationNumbers.has(safe)) citationNumbers.set(safe, { number: ++citationCount, title: label.replace(/[*_`]/gu, '') })
          fragment = `<a href="${escapeHtml(safe)}" target="_blank" rel="noreferrer noopener">${fragment}<sup>${citationNumbers.get(safe).number}</sup></a>`
        }
      }
      fragments.push(fragment)
      return `\u0000${fragments.length - 1}\u0000`
    })
  return escapeHtml(marked)
    .replace(/\*\*([^*\n]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/gu, '<em>$1</em>')
    .replace(/~~([^~\n]+)~~/gu, '<del>$1</del>')
    .replace(/\u0000(\d+)\u0000/gu, (_match, index) => fragments[Number(index)])
}

/**
 * One block of the exported document, rendered from the agent's Markdown.
 *
 * The scan is deliberately block-first: a fenced code block, a table, a heading
 * and a list each own their lines, and everything else is a paragraph. That is
 * enough for what the reports contain and keeps the file self-contained.
 * @param {string} markdown - the written report.
 * @returns {string[]} rendered top-level blocks in reading order.
 */
function markdownToHtml(markdown, scope, outline) {
  const lines = String(markdown).replace(/\r\n/gu, '\n').split('\n')
  const out = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]

    if (/^\s*>/u.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/u.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*> ?/u, ''))
        index += 1
      }
      out.push(`<blockquote><p>${inlineHtml(quote.join('\n')).replace(/\n\n+/gu, '</p><p>')}</p></blockquote>`)
      continue
    }
    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line)) {
      out.push('<hr>')
      index += 1
      continue
    }

    if (/^\s*```/u.test(line)) {
      const language = line.replace(/^\s*```/u, '').trim()
      const body = []
      index += 1
      while (index < lines.length && !/^\s*```/u.test(lines[index])) {
        body.push(lines[index])
        index += 1
      }
      index += 1
      const source = body.join('\n')
      const rendered = syntax?.highlight(source, language) ?? escapeHtml(source)
      out.push(`<pre><code${language === '' ? '' : ` data-language="${escapeHtml(language)}"`}>${rendered}</code></pre>`)
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/u.exec(line)
    if (heading !== null) {
      const level = Math.max(2, heading[1].length)
      let id = ''
      if (heading[1].length >= 2 && heading[1].length <= 4) {
        const anchor = `section-${scope}-${outline.length + 1}`
        outline.push({ anchor, level, text: heading[2].replace(/[*_`]/gu, '').trim() })
        id = ` id="${anchor}"`
      }
      out.push(`<h${level}${id}>${inlineHtml(heading[2])}</h${level}>`)
      index += 1
      continue
    }

    // A table is a header row, a delimiter row, then data rows.
    if (/^\s*\|/u.test(line) && index + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/u.test(lines[index + 1])) {
      const cells = row => row.trim().replace(/^\|/u, '').replace(/\|$/u, '').split('|').map(cell => cell.trim())
      const header = cells(line)
      const body = []
      index += 2
      while (index < lines.length && /^\s*\|/u.test(lines[index])) {
        body.push(cells(lines[index]))
        index += 1
      }
      out.push(`<div class="table-scroll"><table><thead><tr>${header.map(cell => `<th>${inlineHtml(cell)}</th>`).join('')}</tr></thead><tbody>${
        body.map(row => `<tr>${row.map(cell => `<td>${inlineHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
      continue
    }

    if (/^\s*[-*+]\s+/u.test(line) || /^\s*\d+\.\s+/u.test(line)) {
      const ordered = /^\s*\d+\.\s+/u.test(line)
      const pattern = ordered ? /^\s*\d+\.\s+(.*)$/u : /^\s*[-*+]\s+(.*)$/u
      const items = []
      while (index < lines.length && pattern.test(lines[index])) {
        items.push(inlineHtml(pattern.exec(lines[index])[1]))
        index += 1
      }
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}>${items.map(item => `<li>${item}</li>`).join('')}</${tag}>`)
      continue
    }

    if (line.trim() === '') {
      index += 1
      continue
    }

    const paragraph = [line]
    index += 1
    while (index < lines.length && lines[index].trim() !== ''
      && !/^(#{1,6})\s+/u.test(lines[index]) && !/^\s*```/u.test(lines[index])
      && !/^\s*[-*+]\s+/u.test(lines[index]) && !/^\s*\d+\.\s+/u.test(lines[index])
      && !/^\s*[|>]/u.test(lines[index]) && !/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(lines[index])) {
      paragraph.push(lines[index])
      index += 1
    }
    out.push(`<p>${inlineHtml(paragraph.join('\n'))}</p>`)
  }
  return out
}

/** The dateline of one report, as a reader reads it. */
function formatWhen(time) {
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return undefined
  try {
    return new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

/** Only absolute http(s) links become anchors in the exported document. */
function safeHref(url) {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

/** Preserve inline citation order, then add pages consulted during this turn. */
function sourcePages(citations, entries) {
  const pages = new Map(citations.map(source => [source.url, source]))
  for (const entry of entries) {
    for (const source of entry.sources ?? []) {
      if (typeof source.url === 'string') pages.set(source.url, { ...source, ...pages.get(source.url) })
    }
  }
  return [...pages.values()]
}

/** The numbered references of one document, in citation order. */
function referencesHtml(t, scope, entries, documentCitations) {
  const citations = Array.from(citationNumbers, ([url, { title }]) => ({ url, title }))
  const pages = sourcePages([...citations, ...documentCitations], entries)
  if (!pages.length) return ''
  const rows = pages.map((source, index) => {
    const label = escapeHtml(labelOf(source))
    const link = safeHref(source.url)
    const title = link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noreferrer noopener">${label}</a>` : label
    const snippet = source.snippet ? `<p>${escapeHtml(source.snippet)}</p>` : ''
    return `<li id="ref-${scope}-${index + 1}">${title}<small>${escapeHtml(hostOf(source.url))}</small>${snippet}</li>`
  }).join('')
  return `<details class="wsr_sources"><summary>${escapeHtml(t('report.sourceCount', { count: String(pages.length) }))}</summary><ol>${rows}</ol></details>`
}

/** The contents list of one document, from its own headings. */
function contentsHtml(headings, t) {
  if (headings.length < 2) return ''
  const rows = headings.map(heading => `<li data-level="${escapeHtml(heading.level)}"><a href="#${heading.anchor}">${escapeHtml(heading.text)}</a></li>`).join('')
  return `<details class="contents"><summary>${escapeHtml(t('report.outline'))}</summary><ol>${rows}</ol></details>`
}

/** One conversation turn, with the answer and its citations in their original order. */
function exportSection(section, index, t) {
  resetCitations()
  const outline = []
  const blocks = reportParts(section.report, t).flatMap(part => part.html ?? markdownToHtml(part.text, index + 1, outline))
  const groups = []
  for (const block of blocks) {
    if (!groups.length || /^<h[1-6][ >]/u.test(block)) groups.push([])
    groups[groups.length - 1].push(block)
  }
  const body = groups.map(group => `<section class="report-group">${group.join('\n')}</section>`).join('\n')
  const topicTag = index === 0 ? 'h1' : 'h2'
  const when = typeof section.at === 'number' ? formatWhen(section.at) : undefined
  return `<article class="exchange">
    <div class="user-message"><p class="speaker">${escapeHtml(t('report.user'))}</p><${topicTag} class="bubble" dir="auto">${escapeHtml(section.topic)}</${topicTag}></div>
    <div class="reply">
      <header class="byline"><span class="assistant-mark" aria-hidden="true"></span><strong>${escapeHtml(t('report.assistant'))}</strong>${when ? `<span class="dateline">${escapeHtml(when)}</span>` : ''}</header>
      ${contentsHtml(outline, t)}
      <div class="prose wsr_answer">${body}</div>
      ${referencesHtml(t, index + 1, section.entries ?? [], section.document?.citations ?? [])}
    </div>
  </article>`
}

/** Downloadable Markdown retains the assistant's source, including nested blocks. */
function buildMarkdown(report, t) {
  const blocks = [`# ${t('report.documentTitle')}`]
  for (const section of report.sections) {
    const prompt = escapeHtml(section.topic).replace(/([\\*`_\[\]#>|~])/gu, '\\$1')
    blocks.push(`## ${t('report.user')}`, prompt.split(/\r?\n/u).map(line => `> ${line}`).join('\n'),
      `## ${t('report.assistant')}`, section.report)
    const pages = sourcePages(section.document?.citations ?? [], section.entries ?? [])
    if (pages.length) {
      blocks.push(`### ${t('report.sourceCount', { count: String(pages.length) })}`,
        pages.map((page, index) => {
          const url = safeHref(page.url)
          const label = escapeHtml(labelOf(page)).replace(/([\\`*_\[\]])/gu, '\\$1')
          return url ? `${index + 1}. ${label} — <${new URL(url).href}>` : `${index + 1}. ${label}`
        }).join('\n'))
    }
  }
  return blocks.join('\n\n') + '\n'
}

/** Serialize the report as a standalone, self-contained HTML document. */
function buildDocument(report, t, documentLanguage, forPrint = false) {
  const summary = t('report.summary', {
    reports: String(report.sections.length),
    pages: String(report.sources),
  })
  const sites = report.sites.length === 0
    ? ''
    : `<details class="sites"><summary>${escapeHtml(t('report.sites'))} ${report.sites.length}</summary>${report.sites.map(site => `<span class="site">${escapeHtml(site)}</span>`).join('')}</details>`
  const actions = forPrint ? '' : `<div class="document-actions">
    <a download="web-search-report.md" href="data:text/markdown;charset=utf-8,${encodeURIComponent(buildMarkdown(report, t).toWellFormed())}">Markdown ↓</a>
    <button type="button" onclick="window.print()">${escapeHtml(t('report.print'))}</button>
  </div>`
  const sections = report.sections.map((section, index) => exportSection(section, index, t)).join('\n')
  return `<!doctype html>
<html lang="${escapeHtml(documentLanguage)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(report.sections[0]?.topic || t('report.documentTitle'))}</title>
<style>
:root {
  --wsr-ink: var(--ink); --wsr-secondary: var(--muted); --wsr-line: var(--line); --wsr-soft: var(--soft); --wsr-edge: var(--mark);
  color-scheme: light dark;
  --ink: #202123; --muted: #56595c; --paper: #fff; --soft: #f1f1f2;
  --line: #dedee0; --accent: #343638; --mark: #292a2c; --mark-ink: #fff;
}
@media (prefers-color-scheme: dark) {
  :root { --ink: #f1f1f2; --muted: #c0c0c2; --paper: #212121; --soft: #343436;
    --line: #424245; --accent: #d9d9db; --mark: #e8e8e9; --mark-ink: #242426; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1rem/1.7 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; overflow-wrap: anywhere; }
main { max-width: 48rem; margin: auto; padding: clamp(1.5rem, 5vw, 4rem) clamp(1rem, 4vw, 2rem) 5rem; }
.session { border-bottom: 1px solid var(--line); padding-bottom: 1.1rem; }
h1, h2, h3, h4, h5, h6 { line-height: 1.3; letter-spacing: -.025em; text-wrap: pretty; }
h1 { margin: 0; font-size: clamp(1.55rem, 4vw, 2rem); }
.summary, .sites, .dateline, .speaker, .ref-url { color: var(--muted); font-size: .8125rem; }
.summary { margin: .25rem 0 0; }
.sites { margin: .6rem 0 0; }
.site { display: inline-block; margin: .15rem .25rem .15rem 0; padding: .05rem .55rem; border-radius: 1rem; background: var(--soft); }
.exchange { margin-top: clamp(2rem, 6vw, 3.5rem); }
.user-message { width: fit-content; max-width: 85%; margin-inline-start: auto; }
.speaker { margin: 0 .35rem .3rem; text-align: end; font-weight: 600; }
.bubble { font: inherit; letter-spacing: normal; margin: 0; border-radius: 1.4rem; background: var(--soft); padding: .65rem 1.15rem; white-space: pre-wrap; }
.reply { margin-top: 1.75rem; }
.byline { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; font-size: .875rem; }
.assistant-mark { display: inline-grid; place-items: center; width: 1.65rem; height: 1.65rem; border-radius: 50%; background: var(--mark); }
.assistant-mark::before { content: ""; width: .67rem; height: .49rem; border: 1.5px solid var(--mark-ink); border-radius: .22rem .22rem .22rem 0; }
.dateline { margin-inline-start: .25rem; }
.prose { margin-top: .9rem; }
.prose > * { margin: 0 0 1em; }
.prose :is(h2,h3,h4,h5,h6) { margin: 1.3em 0 .5em; }
.prose > :first-child { margin-top: 0; }
h2 { font-size: 1.4rem; } h3 { font-size: 1.12rem; }
ol, ul { padding-inline-start: 1.55rem; }
li + li { margin-top: .3rem; }
a { color: var(--accent); text-underline-offset: .18em; }
sup { margin-inline-start: .12rem; font-size: .7em; }
pre, code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
code { background: var(--soft); border-radius: .3rem; padding: .12em .32em; font-size: .88em; }
pre { background: var(--soft); padding: 1rem; border-radius: .8rem; overflow-x: auto; line-height: 1.5; }
pre code { background: none; padding: 0; }
.table-scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: .92em; }
td, th { padding: .5em .75em; text-align: start; vertical-align: top; border-bottom: 1px solid var(--line); }
th { background: var(--soft); }
.contents { margin-top: .7rem; color: var(--muted); font-size: .875rem; }
.contents summary { width: fit-content; cursor: pointer; padding: .25rem .8rem; border: 1px solid var(--line); border-radius: 1rem; }
.contents ol { margin: .35rem 0; }
.contents li[data-level="3"] { margin-inline-start: .6rem; }
.contents li[data-level="4"] { margin-inline-start: 1.2rem; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.document-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .85rem; }
.document-actions > * { display: inline-flex; align-items: center; box-sizing: border-box; padding: .35rem .85rem; border: 1px solid var(--line); border-radius: 999px; background: var(--paper); color: var(--ink); font: 550 .82rem/1.45 system-ui, sans-serif; text-decoration: none; cursor: pointer; }
.document-actions button { background: var(--ink); color: var(--paper); border-color: var(--ink); }
${ANSWER_STYLE}
${crystalControls('.document-actions > :is(a, button), .contents summary, .wsr_sources > summary', '.document-actions button')}
${syntax?.tokenColors ?? ''}
@page {
  size: A4; margin: 17mm 19mm 20mm;
  @bottom-right { content: counter(page) " / " counter(pages); color: #56595c; font: 9pt system-ui, sans-serif; }
}
/* Let interactive figures use the page width while keeping the prose readable. */
@media screen {
  main:has(wsr-interactive-report) { max-width:64rem; }
  main:has(wsr-interactive-report) .session { display:flex; align-items:center; gap:.6rem 1rem; flex-wrap:wrap; }
  main:has(wsr-interactive-report) .session h1 { font-size:.95rem; }
  main:has(wsr-interactive-report) .document-actions { margin:0; margin-inline-start:auto; }
  .exchange:has(wsr-interactive-report) .user-message { width:auto; max-width:100%; margin-inline:0; }
  .exchange:has(wsr-interactive-report) :is(.speaker,.byline) { display:none; }
  .exchange:has(wsr-interactive-report) .bubble { padding:0; background:none; font:650 clamp(1.7rem,4vw,3rem)/1.28 Georgia,"Yu Mincho",serif; letter-spacing:-.035em; }
  .exchange:has(wsr-interactive-report) .wsr_answer { max-inline-size:none; }
  .exchange:has(wsr-interactive-report) .report-group > :is(p,ul,ol) { max-inline-size:70ch; }
  .exchange:has(wsr-interactive-report) .report-group:first-child > p:first-child { font:1.12rem/1.85 Georgia,"Yu Mincho",serif; margin-bottom:1.75rem; }
}
@media print {
  :root { color-scheme: light; --paper: #fff; --ink: #202123; --muted: #515256; --line: #c9cbcd; --soft: #f4f4f4; --mark: #252525; --mark-ink: #fff; }
  body, .wsr_answer, .wsr_answer > div:first-child { font-size: 11.25pt; line-height: 1.65; }
  main { max-width: none; padding: 0; }
  .document-actions, .contents, .sites, .assistant-mark { display: none; }
  .session, .speaker, .byline { display: none; }
  .exchange { margin: 0; }
  .exchange + .exchange { break-before: page; }
  .user-message { width: auto; max-width: none; margin: 0; }
  .bubble { padding: 0 0 3mm; background: none; border-radius: 0; border-bottom: 1pt solid var(--ink); font: bold 20pt/1.25 system-ui, sans-serif; }
  .reply { margin-top: 4mm; }
  .report-group { break-inside: avoid-page; }
  .report-group:has(wsr-interactive-report ~ wsr-interactive-report, tr:nth-child(n+9), li:nth-child(n+9), p:nth-of-type(n+5)) { break-inside: auto; }
  .byline, .user-message, .wsr_sources summary, h1, h2, h3, h4, h5, h6 { break-after: avoid; }
  wsr-interactive-report { break-inside: avoid-page; }
  .wsr_answer, .wsr_answer:is(:lang(ja), :lang(zh)) { max-inline-size: none; }
  .wsr_answer :is(h1,h2) { margin-top: 1.15em; font-size: 15pt; }
  .wsr_answer a[target="_blank"]:not(:has(img)) { padding: 0; color: var(--ink); background: none; }
  p, li { orphans: 3; widows: 3; }
  .table-scroll, pre { overflow: visible; }
  table { table-layout: fixed; } thead { display: table-header-group; }
  pre, pre code { white-space: pre-wrap; overflow-wrap: anywhere; }
  tr, .wsr_sources li { break-inside: avoid; }
  .wsr_sources { margin-top: 5mm; }
  .wsr_sources::details-content { display: contents; content-visibility: visible; }
  .wsr_sources > summary { display: block; padding: 0; border: 0; border-radius: 0; font-size: 11pt; background: none; }
  .wsr_sources > ol { column-width: 64mm; column-gap: 8mm; }
  .wsr_sources > ol > li { padding: 1.5mm 0; font-size: 10pt; }
  .wsr_sources[open] > summary { background: transparent; }
  .wsr_sources li small, .wsr_sources li p { font-size: 9pt; }
}
</style>
</head>
<body>
<main>
<header class="session">
<h1>${escapeHtml(t('report.documentTitle'))}</h1>
<p class="summary">${escapeHtml(summary)}</p>
${actions}
</header>
${sections}
${sites}
</main>
${sections.includes('<wsr-interactive-report ') ? `<script>(${installReportElement.toString().replace(/<\/script/gi, '<\\/script')})()</script>` : ''}
${!forPrint && sections.includes('class="wsr_wait"') ? `<script>${waitTotals}
${updateWait}
document.addEventListener('input', updateWait)</script>` : ''}
</body>
</html>
`
}

/** Start the standalone document download and report whether it began. */
function downloadDocument(content, extension) {
  const type = extension === 'md' ? 'text/markdown' : 'text/html'
  const blob = new Blob([content], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/gu, '-')
  // A detached anchor still starts the download, as the Host's own export does:
  // the screen touches no element outside the pane it renders into.
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `web-search-report-${stamp}.${extension}`
  anchor.rel = 'noreferrer'
  try {
    anchor.click()
  } finally {
    setTimeout(() => { URL.revokeObjectURL(url) }, 0)
  }
}

/** Open a separate, printable report so printing never includes the host interface. */
function printDocument(html) {
  const preview = window.open('', '_blank')
  if (!preview) throw new Error('Print window blocked')
  preview.opener = null
  preview.document.open()
  preview.document.write(html)
  preview.document.close()
  for (const sourceList of preview.document.querySelectorAll('.wsr_sources')) sourceList.open = true
  preview.focus()
  preview.print()
}

/**
 * Build the plugin from its module table.
 * @param {Function} require - the loader's module resolver (shared modules by exact name).
 * @returns {object} the plugin: its `inject` list and `apply`.
 */
function createPlugin(require) {
  const React = require('react')
  const h = React.createElement
  const Fragment = React.Fragment
  // Keep host Markdown functionality, including code copy, math, and file links.
  const { MarkdownText } = require('@deepseek-ai/dsh-client-ui-primitives/client')

  /** One cited page: its link, its site, its date, and the provider's excerpt. */
  function SourceRow({ source, t }) {
    const label = labelOf(source)
    // The provider's URLs are untrusted: only http(s) becomes navigable, and any
    // other scheme stays readable text rather than a live link.
    const href = safeHref(source.url)
    return h('li', null,
      href === undefined
        ? h('span', { className: cls.sourceLink }, label)
        : h('a', {
          className: cls.sourceLink,
          href,
          target: '_blank',
          rel: 'noreferrer noopener',
          title: t('report.openSource', { title: label }),
        }, label),
      h('small', null, hostOf(source.url)),
      typeof source.publishedAt === 'string' && source.publishedAt.length > 0
        ? h('span', { className: cls.sourceMeta }, t('report.published', { date: source.publishedAt }))
        : null,
      typeof source.snippet === 'string' && source.snippet.length > 0
        ? h('p', { className: cls.snippet }, source.snippet)
        : null,
    )
  }

  /** The Markdown chrome the host renderer needs, in this plugin's language. */
  const markdownLabels = (t) => ({
    code: { copyLabel: t('report.copy'), copiedLabel: t('report.copied') },
    footnotes: t('report.footnotes'),
  })

  /**
   * The sources a section cites, collapsed behind a disclosure so they never
   * compete with the report they support.
   */
  function SourceList({ entries, citations, t }) {
    const pages = sourcePages(citations, entries)
    if (!pages.length) return null
    return h('details', { className: 'wsr_sources' },
      h('summary', null, t('report.sourceCount', { count: String(pages.length) })),
      h('ol', null, ...pages.map(source => h(SourceRow, { key: source.url, source, t }))))
  }

  function OutlineMenu({ sections, container, t }) {
    if (!sections.some(section => section.document?.headings?.length > 1)) return null
    const jump = event => {
      const select = event.currentTarget
      if (!select.value) return
      const [turn, position] = select.value.split('/').map(Number)
      select.value = ''
      const answer = container.current?.querySelectorAll('.wsr_answer')[turn]
      const heading = answer?.querySelectorAll(':scope > div > :is(h2,h3,h4)')[position]
      if (heading) {
        heading.tabIndex = -1
        heading.focus({ preventScroll: true })
        heading.scrollIntoView({ block: 'start' })
      }
    }
    return h('select', { className: 'wsr_outlineMenu', 'aria-label': t('report.outline'), defaultValue: '', onChange: jump },
      h('option', { value: '', disabled: true }, t('report.outline')),
      ...sections.map((section, index) => h('optgroup', { key: section.turn, label: section.topic },
        ...(section.document?.headings ?? []).map((heading, position) =>
          h('option', { key: position, value: `${index}/${position}` }, heading.text)))))
  }

  /** The same prompt and reply in the sidebar and the expanded reader. */
  function ReportSection({ section, t, onRead }) {
    const expanded = onRead === undefined
    const when = typeof section.at === 'number' ? formatWhen(section.at) : undefined
    return h('article', { className: expanded ? cls.readerPage : cls.card },
      h('div', { className: cls.prompt },
        h('p', { className: cls.speaker }, t('report.user')),
        h('p', { className: cls.bubble, dir: 'auto' }, section.topic)),
      h('header', { className: cls.cardHead },
        h('div', { className: cls.heading },
          h('strong', { className: cls.assistant }, h(ReportGlyph), t('report.assistant')),
          h('p', { className: expanded ? cls.readerMeta : cls.meta },
            when === undefined ? null : h('span', null, when),
            h('span', null, t('report.citations', { count: String(section.document?.citations?.length ?? 0) })),
            h('span', null, t('report.pagesCited', { count: String(section.entries.length) })))),
        expanded ? null : h('button', {
          type: 'button', className: cls.readButton, onClick: onRead, title: t('report.read'),
        }, t('report.read'))),
      h('div', { className: `wsr_answer ${expanded ? cls.readerProse : cls.prose}` },
        ...reportParts(section.report, t).map((part, key) => part.html
          ? h('div', { key, onInput: updateWait, dangerouslySetInnerHTML: { __html: part.html } })
          : h(MarkdownText, { key, text: part.text, labels: markdownLabels(t) }))),
      h(SourceList, { entries: section.entries, citations: section.document?.citations ?? [], t }))
  }

  /**
   * The whole-window reader. A right-Sidebar pane is ~300px, which is narrower
   * than a document can be read at; this layer gives one report the full width,
   * large type and a single column, and Esc returns to the pane.
   */
  function ReportReader({ section, t, onClose }) {
    const container = React.useRef(null)
    React.useEffect(() => {
      const previous = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = previous }
    }, [])
    return h('div', { ref: container, className: cls.reader, role: 'dialog', 'aria-modal': 'true', 'aria-label': section.topic },
      h('header', { className: cls.readerBar },
        h('span', { className: cls.readerIndex }, t('tab.title')),
        h(OutlineMenu, { sections: [section], container, t }),
        h('button', {
          type: 'button',
          className: cls.readerClose,
          onClick: onClose,
          'aria-label': t('report.closeReader'),
          title: t('report.closeReader'),
        }, '×')),
      h(ReportSection, { section, t }))
  }

  /** The report screen: the tab body, and the only place the report is drawn. */
  function ReportScreen({ t, useProjection, useDocumentPortal }) {
    const report = readReport(useProjection(KEY))
    const [reading, setReading] = React.useState(undefined)
    const Portal = useDocumentPortal()
    React.useEffect(() => {
      if (reading === undefined) return undefined
      const onKeyDown = (event) => {
        if (event.key === 'Escape') setReading(undefined)
      }
      window.addEventListener('keydown', onKeyDown)
      return () => { window.removeEventListener('keydown', onKeyDown) }
    }, [reading])
    const container = React.useRef(null)
    const titleId = React.useMemo(nextScreenId, [])
    const [phase, setPhase] = React.useState('idle')
    const timer = React.useRef(undefined)
    React.useEffect(() => () => { clearTimeout(timer.current) }, [])
    const empty = report.sections.length === 0
    const exportReport = event => {
      const format = event.currentTarget.value
      event.currentTarget.value = ''
      let next = 'exported'
      try {
        const language = document.documentElement.lang || 'en'
        if (format === 'pdf') {
          printDocument(buildDocument(report, t, language, true))
          next = 'printOpened'
        } else if (format === 'md') {
          downloadDocument(buildMarkdown(report, t), 'md')
        } else {
          downloadDocument(buildDocument(report, t, language), 'html')
        }
      } catch {
        next = 'failed'
      }
      setPhase(next)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => { setPhase('idle') }, 5000)
    }
    return h('section', { className: cls.root, 'aria-labelledby': titleId },
      h('header', { className: cls.header },
        h('div', { className: cls.heading },
          h('h2', { className: cls.title, id: titleId }, t('tab.title')),
          h('p', { className: cls.summary }, t('report.summary', {
            reports: String(report.sections.length),
            pages: String(report.sources),
          }))),
        phase === 'idle'
          ? null
          : h('p', { className: phase === 'failed' ? cls.failureNotice : cls.notice, role: 'status' },
            t(phase === 'failed' ? 'report.exportFailed' : `report.${phase}`)),
        h('div', { className: cls.toolbar },
          h(OutlineMenu, { sections: report.sections, container, t }),
          h('select', {
            className: cls.export, 'aria-label': t('report.export'), defaultValue: '',
            onChange: exportReport, disabled: empty,
          }, h('option', { value: '', disabled: true }, t('report.export')),
          h('option', { value: 'html' }, 'HTML'),
          h('option', { value: 'md' }, 'Markdown (.md)'),
          h('option', { value: 'pdf' }, t('report.print')))),
      ),
      empty && report.pending === 0
        ? h('div', { className: cls.empty },
          h('p', { className: cls.emptyTitle }, t('report.empty.title')),
          h('p', { className: cls.emptyBody }, t('report.empty.body')),
          h('p', { className: cls.emptyHint }, t('report.empty.hint')))
        : h(Fragment, null,
          h('div', { ref: container, className: cls.list },
            ...report.sections.map((section, index) => h(ReportSection, {
              key: String(section.turn), section, t, onRead: () => { setReading(index) },
            })),
            report.sites.length === 0 ? null : h('details', { className: cls.sites },
              h('summary', null, t('report.sites'), ' ', String(report.sites.length)),
              ...report.sites.map(site => h('span', { className: cls.site, key: site }, site)))),
          report.pending === 0
            ? null
            : h('p', { className: cls.pending, role: 'status' },
              h('span', { className: cls.pendingMark, 'aria-hidden': 'true' }),
              t('report.pending', { count: String(report.pending) }))),
      reading === undefined || report.sections[reading] === undefined
        ? null
        : h(Portal, null,
          h(ReportReader, {
            section: report.sections[reading],
            t,
            onClose: () => { setReading(undefined) },
          })),
    )
  }

  /** The tab chip: the report name with its search count once there is one. */
  function ReportTitle({ t, useProjection }) {
    const count = readReport(useProjection(KEY)).sections.length
    return h('span', { className: cls.chip },
      t('tab.title'),
      count > 0 ? h('span', { className: cls.chipCount }, String(count)) : null)
  }

  /** A magnifier over a document: the same mark the report's icon uses. */
  function ReportGlyph() {
    return h('svg', {
      viewBox: '0 0 16 16',
      width: 14,
      height: 14,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
      className: cls.headerGlyph,
    },
    h('rect', { x: 1.75, y: 2.75, width: 9.5, height: 8.5, rx: 1.5 }),
    h('path', { d: 'M4 5.5h5M4 8h4' }),
    h('circle', { cx: 11, cy: 10.5, r: 2.25 }),
    h('path', { d: 'm12.6 12.1 1.65 1.65' }))
  }

  /** The Session-header control that reveals the screen. */
  function HeaderAction({ t, useProjection, openReport }) {
    const count = readReport(useProjection(KEY)).sections.length
    const label = count > 0 ? t('header.openWithCount', { count: String(count) }) : t('header.open')
    const [failed, setFailed] = React.useState(false)
    React.useEffect(() => {
      if (!failed) return undefined
      const timer = setTimeout(() => { setFailed(false) }, 5000)
      return () => { clearTimeout(timer) }
    }, [failed])
    return h(Fragment, null,
      h('button', {
        type: 'button',
        className: cls.headerButton,
        onClick: () => { setFailed(!openReport()) },
        'aria-label': label,
        title: label,
      },
      h(ReportGlyph),
      count > 0 ? h('span', { className: cls.headerCount, 'aria-hidden': 'true' }, String(count)) : null),
      failed ? h('span', { className: cls.headerNotice, role: 'status' }, t('report.openFailed')) : null)
  }

  return {
    inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'],
    apply(ctx) {
      syntax = installReportElement()
      for (const key of ['wsr-report', 'wsr-workflow', 'wsr-wait']) {
        ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
          name: 'conversation.chat.markdown.fence', key, id: TAB_ID + '/' + key, locale: NS,
        }, ({ code, streaming, children, t }) => {
          const html = !streaming && widgetHtml(key, code, t)
          return html ? h('div', { className: 'wsr_answer', onInput: updateWait, dangerouslySetInnerHTML: { __html: html } }) : children
        }))
      }
      ctx.effect(() => ctx.locale.register(NS, { en, ja, zh }), 'web-search-report: dictionaries')
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: KIND,
        priority: 'extension',
        title: () => t('tab.title'),
        guide: [{
          id: 'report',
          order: 40,
          title: () => t('guide.title'),
          description: () => t('guide.description'),
        }],
      }), 'web-search-report: tab type')
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS,
      }, ReportScreen))
      ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS,
      }, ReportTitle))
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: HEADER_ID,
        order: 5,
        locale: NS,
        inject: () => ({
          // A tab that cannot open must not throw out of the click handler, and the
          // user must still learn that nothing opened: the control reports the outcome.
          openReport: () => {
            try {
              ctx.sidebarRight.openTab(KIND)
              return true
            } catch (error) {
              console.error('web-search-report: the report tab could not be opened', error)
              return false
            }
          },
        }),
      }, HeaderAction))
    },
  }
}

window.__ModuleLoader__.load({
  id: '@local/web-search-report',
  factory(require) {
    return createPlugin(require)
  },
  meta: () => ({ stylesheets: { 'src/client/report.css': { text: () => STYLESHEET } } }),
})
