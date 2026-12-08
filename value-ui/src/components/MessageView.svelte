<script>
  /**
   * One assistant message: its prose, and the interface its blocks describe.
   *
   * The reader is the only place that decides what a fence becomes, and it
   * decides from the validated block — never from the raw text. A fence this
   * renderer does not own has already been folded back into the prose, so a
   * code example in a report looks exactly as the author wrote it.
   */
  import { readMessage } from '../lib/message.js'
  import { renderMarkdown } from '../lib/markdown.js'
  import ReportView from './ReportView.svelte'
  import LegacyWorkflow from './LegacyWorkflow.svelte'
  import LegacyWait from './LegacyWait.svelte'

  let {
    /** @type {string} the assistant message as Markdown */
    text,
    /** @type {string} the document language */
    locale = 'ja',
  } = $props()

  /**
   * The parsed parts. Re-parsed whenever the text changes, which during
   * streaming is every token; parsing is linear and bounded by the message size.
   */
  const parsed = $derived(readMessage(text))

  /** Forgetting `dir` when the document is left-to-right keeps inherited layout. */
  const rtl = $derived(locale.startsWith('ar') || locale.startsWith('he'))
</script>

<div class="vui_message" dir={rtl ? 'rtl' : 'ltr'}>
  {#each parsed.parts as part, index (index)}
    {#if part.kind === 'prose'}
      {@html renderMarkdown(part.text)}
    {:else if part.kind === 'block'}
      {#if part.block.kind === 'report'}
        <ReportView report={part.block} {locale} {rtl} streaming={part.streaming === true} />
      {:else if part.block.kind === 'workflow'}
        <LegacyWorkflow block={part.block} />
      {:else if part.block.kind === 'wait'}
        <LegacyWait block={part.block} {locale} />
      {/if}
    {:else if part.kind === 'pending'}
      <!-- A fence still arriving: show its size, not a broken interface. -->
      <p class="vui_pending" role="status">
        <span class="vui_pendingMark" aria-hidden="true"></span>
        レポートを生成しています…
      </p>
    {:else if part.kind === 'invalid'}
      <div class="vui_invalid" role="note">
        <p class="vui_invalidTitle">このブロックは表示できません</p>
        <p class="vui_invalidReason">{part.problem}</p>
        <details>
          <summary>受け取った内容</summary>
          <pre><code>{part.text}</code></pre>
        </details>
      </div>
    {/if}
  {/each}
</div>

<style>
  .vui_message { min-width: 0; }
  .vui_message :global(> * + *) { margin-top: 1em; }
  .vui_message :global(p) { margin: 0; line-height: 1.8; }
  .vui_message :global(h1) { font-size: 1.4em; }
  .vui_message :global(h2) { font-size: 1.25em; }
  .vui_message :global(h3) { font-size: 1.1em; }
  .vui_message :global(:is(h1,h2,h3,h4)) { margin: 1.4em 0 0; color: var(--vui-ink); line-height: 1.4; }
  .vui_message :global(:is(ul,ol)) { margin: 0; padding-inline-start: 1.5em; }
  .vui_message :global(li + li) { margin-top: 0.35em; }
  .vui_message :global(a) { color: var(--vui-accent); text-underline-offset: 0.18em; }
  .vui_message :global(code) { padding: 0.12em 0.32em; border-radius: 4px; background: var(--vui-soft); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.9em; }
  .vui_message :global(pre) { margin: 0; padding: 12px; border: 1px solid var(--vui-line); border-radius: 10px; background: var(--vui-soft); overflow-x: auto; }
  .vui_message :global(pre code) { padding: 0; background: none; }
  .vui_message :global(blockquote) { margin: 0; padding-inline-start: 1em; border-inline-start: 3px solid var(--vui-line); color: var(--vui-muted); }
  .vui_message :global(hr) { margin: 1.4em 0; border: 0; height: 1px; background: var(--vui-line); }
  .vui_message :global(.table-scroll) { overflow-x: auto; }
  .vui_message :global(table) { width: 100%; border-collapse: collapse; font-size: 0.92em; }
  .vui_message :global(th), .vui_message :global(td) { padding: 6px 10px; text-align: start; border-bottom: 1px solid var(--vui-line); }
  .vui_message :global(thead th) { background: var(--vui-soft); font-weight: 550; }

  .vui_pending { display: flex; gap: 8px; align-items: center; color: var(--vui-muted); font-size: 12px; }
  .vui_pendingMark { width: 7px; height: 7px; border-radius: 50%; background: var(--vui-accent); }
  @media (prefers-reduced-motion: no-preference) {
    .vui_pendingMark { animation: vui-pulse 1.4s ease-in-out infinite; }
  }
  @keyframes vui-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }

  .vui_invalid { padding: 10px 12px; border: 1px solid var(--vui-warn); border-radius: 10px; }
  .vui_invalidTitle { margin: 0; color: var(--vui-warn); font-size: 12px; font-weight: 600; }
  .vui_invalidReason { margin: 2px 0 0; color: var(--vui-muted); font-size: 11px; line-height: 16px; }
  .vui_invalid summary { margin-top: 6px; color: var(--vui-muted); font-size: 11px; cursor: pointer; }
  .vui_invalid pre { max-height: 240px; overflow: auto; }
</style>
