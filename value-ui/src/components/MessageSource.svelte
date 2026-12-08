<script>
  /**
   * Where the reader's own document comes from: their clipboard, or a file.
   *
   * The demo document proves the renderer works; this panel is how somebody
   * checks their own reply from DSH. A pasted message is rendered exactly like
   * the demo's, so the entry point adds no second code path.
   *
   * The panel never renders the document itself: it hands text up and lets the
   * page own it, which keeps "where the text came from" separate from "what the
   * text means".
   */

  let {
    /** @type {(text: string) => void} receives the loaded Markdown */
    onload,
    /** @type {() => void} restores the bundled demo */
    onclear,
  } = $props()

  /** The pasted or dropped text, before it is applied. */
  let draft = $state('')
  /** What went wrong reading a file, in the reader's terms. */
  let problem = $state('')
  /** The file name last read, so the reader can tell which document is shown. */
  let fileName = $state('')

  /** One message larger than this is refused rather than frozen in the page. */
  const MAX_CHARS = 1_000_000

  /** Apply the pasted text. */
  function applyDraft() {
    problem = ''
    if (draft.trim() === '') {
      problem = 'まだ何も貼り付けられていません。'
      return
    }
    if (draft.length > MAX_CHARS) {
      problem = `長すぎます（${draft.length.toLocaleString('ja')} 文字）。${MAX_CHARS.toLocaleString('ja')} 文字までにしてください。`
      return
    }
    fileName = ''
    onload(draft)
  }

  /** Read one dropped or chosen file as text. */
  async function readFile(file) {
    problem = ''
    if (file === undefined) return
    if (file.size > MAX_CHARS * 3) {
      problem = `ファイルが大きすぎます（${Math.round(file.size / 1024).toLocaleString('ja')} KB）。`
      return
    }
    try {
      const text = await file.text()
      draft = text
      fileName = file.name
      onload(text)
    } catch (error) {
      problem = `ファイルを読めませんでした: ${error instanceof Error ? error.message : String(error)}`
    }
  }

  /** Handle the file picker. */
  function onPick(event) {
    const file = event.currentTarget.files?.[0]
    void readFile(file)
    // Allow choosing the same file again after an edit.
    event.currentTarget.value = ''
  }

  /** Handle a drop anywhere on the zone. */
  function onDrop(event) {
    event.preventDefault()
    void readFile(event.dataTransfer?.files?.[0])
  }

  /** Clear both the draft and the rendered document. */
  function clearAll() {
    draft = ''
    fileName = ''
    problem = ''
    onclear()
  }
</script>

<section class="vui_source" aria-labelledby="vui-source-title">
  <h2 class="vui_sourceTitle" id="vui-source-title">自分のレポートを表示</h2>
  <p class="vui_sourceHint">
    DSH の回答をそのまま貼り付けるか、保存した Markdown を選んでください。
    <code>wsr-report</code> ブロックがレポートになり、それ以外は本文として表示されます。
  </p>

  <label class="vui_sourceLabel" for="vui-source-text">Markdown</label>
  <textarea
    id="vui-source-text"
    class="vui_sourceText"
    bind:value={draft}
    rows="6"
    spellcheck="false"
    placeholder={'```wsr-report\n{ "title": "…", "inputs": […], "elements": […] }\n```'}
    ondrop={onDrop}
    ondragover={(event) => event.preventDefault()}
  ></textarea>

  <div class="vui_sourceActions">
    <button type="button" class="vui_primary" onclick={applyDraft}>この内容を表示</button>
    <label class="vui_filePick">
      <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onchange={onPick} />
      ファイルを選ぶ
    </label>
    <button type="button" onclick={clearAll}>デモに戻す</button>
    {#if fileName}
      <span class="vui_fileName" role="status">{fileName} を読み込みました</span>
    {/if}
  </div>

  {#if problem}
    <p class="vui_sourceProblem" role="alert">{problem}</p>
  {/if}
</section>

<style>
  .vui_source {
    margin-top: 1.4rem; padding: 12px 14px; border: 1px solid var(--vui-line); border-radius: 12px;
    background: var(--vui-paper);
  }
  .vui_sourceTitle { margin: 0; color: var(--vui-ink); font-size: 13px; font-weight: 650; }
  .vui_sourceHint { margin: 4px 0 10px; color: var(--vui-muted); font-size: 12px; line-height: 18px; }
  .vui_sourceHint code { padding: 0.1em 0.3em; border-radius: 4px; background: var(--vui-soft); font-size: 0.95em; }
  .vui_sourceLabel { display: block; color: var(--vui-muted); font-size: 11px; font-weight: 600; }
  .vui_sourceText {
    box-sizing: border-box; width: 100%; margin-top: 4px; padding: 8px 10px;
    border: 1px solid var(--vui-line); border-radius: 8px; background: var(--vui-soft); color: var(--vui-ink);
    font: 12px/1.6 ui-monospace, SFMono-Regular, Consolas, monospace; resize: vertical;
  }
  .vui_sourceActions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
  .vui_sourceActions button, .vui_filePick {
    box-sizing: border-box; min-height: 32px; padding: 5px 13px; border: 1px solid var(--vui-line);
    border-radius: 999px; background: var(--vui-paper); color: var(--vui-ink); cursor: pointer;
    font: inherit; font-size: 13px; display: inline-flex; align-items: center;
  }
  .vui_sourceActions button.vui_primary { border-color: var(--vui-accent); background: var(--vui-accent); color: #fff; }
  .vui_filePick input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .vui_fileName { color: var(--vui-muted); font-size: 11px; }
  .vui_sourceProblem { margin: 8px 0 0; color: var(--vui-warn); font-size: 12px; }
  .vui_sourceActions :is(button, .vui_filePick):focus-within,
  .vui_sourceActions button:focus-visible,
  .vui_sourceText:focus-visible { outline: 2px solid var(--vui-accent); outline-offset: 2px; }
</style>
