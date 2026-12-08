<script>
  /**
   * The demo shell: a document an LLM could have produced, rendered live.
   *
   * It exists to show and test the whole path — Markdown with a `wsr-report`
   * fence in it, the streaming reader, the validated document, the reactive
   * controls — without needing a model in the loop. The "stream" button feeds
   * the same document in growing chunks, which is the behaviour the reader has
   * to survive.
   */
  import MessageView from './components/MessageView.svelte'
  import MessageSource from './components/MessageSource.svelte'
  import demoReport from './lib/demo-report.json'

  /** The note that opens the demo document. */
  const INTRO = `## サーバー運用コストの試算

台数と単価、削減率を決めると、月額と累積費用が出ます。下の数値を動かすと、その場で計算し直します。`

  /** The note that closes it. */
  const OUTRO = `この節の数値は、上のブロックが持つ入力だけから計算しています。外部のデータを参照していません。`

  /** The document, with the report placed between its two prose paragraphs. */
  const MESSAGE = `${INTRO}

\`\`\`wsr-report
${JSON.stringify(demoReport, null, 2)}
\`\`\`

${OUTRO}
`

  /** What the reader sees: the whole message, or a growing prefix of it. */
  let shown = $state(MESSAGE)
  /** Progress of the simulated stream, as a fraction of the message. */
  let progress = $state(1)
  /** @type {ReturnType<typeof setInterval>|undefined} */
  let timer

  /** Stop any stream in flight. */
  function stopStream() {
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
  }

  /** Feed the message in chunks, the way tokens arrive. */
  function stream() {
    stopStream()
    let length = 0
    shown = ''
    progress = 0
    timer = setInterval(() => {
      // Uneven chunks: a stream does not arrive at a constant rate.
      length = Math.min(MESSAGE.length, length + 12 + Math.floor(Math.random() * 90))
      shown = MESSAGE.slice(0, length)
      progress = length / MESSAGE.length
      if (length >= MESSAGE.length) stopStream()
    }, 40)
  }

  /** Show one finished document, whoever supplied it. */
  function show(text) {
    stopStream()
    shown = text
    progress = 1
  }

  $effect(() => () => { stopStream() })
</script>

<main class="vui_page">
  <header class="vui_pageHead">
    <p class="vui_eyebrow">生成型UI — 宣言的なレポート</p>
    <h1>インタラクティブレポート</h1>
    <p class="vui_lede">
      モデルは UI を組み立てる命令ではなく、値と計算式と要素を JSON で書きます。
      この画面はその宣言を検証し、操作できる文書として描きます。数値を動かしてもモデルは呼ばれません。
    </p>
    <div class="vui_actions">
      <button type="button" onclick={() => show(MESSAGE)} disabled={progress === 1}>完成したレポート</button>
      <button type="button" onclick={stream} class="vui_primary">ストリーミングで流す</button>
    </div>
    {#if progress > 0 && progress < 1}
      <p class="vui_progress" role="status">受信 {Math.round(progress * 100)}%</p>
    {/if}
  </header>

  <MessageSource onload={show} onclear={() => show(MESSAGE)} />

  <article class="vui_document">
    <MessageView text={shown} locale="ja" />
  </article>

  <footer class="vui_pageFoot">
    <p>
      この文書は <code>wsr-report</code> ブロック1つと前後の段落だけでできています。
      計算は制限付きの式評価器が行い、任意の JavaScript は実行しません。
    </p>
  </footer>
</main>

<style>
  .vui_page { max-width: 48rem; margin: auto; padding: clamp(1.5rem, 5vw, 3.5rem) clamp(1rem, 4vw, 2rem) 5rem; }
  .vui_pageHead { padding-bottom: 1.2rem; border-bottom: 1px solid var(--vui-line); }
  .vui_eyebrow { margin: 0; color: var(--vui-accent); font-size: 11px; font-weight: 600; letter-spacing: 0.06em; }
  .vui_pageHead h1 { margin: 4px 0 0; font-size: clamp(1.5rem, 4vw, 1.9rem); line-height: 1.3; letter-spacing: -0.02em; }
  .vui_lede { margin: 10px 0 0; color: var(--vui-muted); font-size: 14px; line-height: 1.8; }
  .vui_actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .vui_actions button {
    box-sizing: border-box; min-height: 34px; padding: 5px 14px; border: 1px solid var(--vui-line);
    border-radius: 999px; background: var(--vui-paper); color: var(--vui-ink); cursor: pointer;
    font: inherit; font-size: 13px;
  }
  .vui_actions button.vui_primary { border-color: var(--vui-accent); background: var(--vui-accent); color: #fff; }
  .vui_actions button:disabled { opacity: 0.45; cursor: default; }
  .vui_actions button:focus-visible { outline: 2px solid var(--vui-accent); outline-offset: 2px; }
  .vui_progress { margin: 8px 0 0; color: var(--vui-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .vui_document { margin-top: 1.6rem; }
  .vui_pageFoot { margin-top: 2.5rem; padding-top: 1.2rem; border-top: 1px solid var(--vui-line); color: var(--vui-muted); font-size: 12px; line-height: 1.8; }
  .vui_pageFoot code { padding: 0.1em 0.3em; border-radius: 4px; background: var(--vui-soft); font-size: 0.95em; }
</style>
