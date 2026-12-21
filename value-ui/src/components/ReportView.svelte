<script>
  /**
   * One interactive report.
   *
   * This is the reactive core: every control writes into `state`, and every
   * element reads numbers derived from it. Nothing here calls back to a model —
   * a slider move recomputes locally, which is the whole point.
   *
   * Two invariants:
   *
   * - One scope. Inputs and derived values live in the same name space, so a
   *   formula cannot tell them apart and a document can rename either freely.
   * - One failure never blanks the report. A broken element says why, in place,
   *   and its neighbours keep working.
   */
  import { formatValue } from '../lib/format.js'
  import { resolveValues, evaluateAt } from '../lib/model.js'
  import GraphicStory from './GraphicStory.svelte'
  import Sequence from './Sequence.svelte'
  import CodeSample from './CodeSample.svelte'
  import Control from './Control.svelte'
  import Kpi from './Kpi.svelte'
  import ChartView from './ChartView.svelte'
  import DataTable from './DataTable.svelte'
  import Diagram from './Diagram.svelte'

  let {
    /** @type {object} the validated report document */
    report,
    /** @type {string} the document language, for number formatting */
    locale = 'ja',
    /** @type {boolean} the document is written right to left */
    rtl = false,
    /** @type {boolean} the block is still streaming, so values may still change */
    streaming = false,
  } = $props()

  /** The current value of every input, keyed by id. */
  let state = $state.raw(initialState())

  /** A fresh state object from the document's declared defaults. */
  function initialState() {
    const next = {}
    for (const input of report.inputs) next[input.id] = input.value
    return next
  }

  // A new document (a re-render of the same block, or a stream that grew) resets
  // only the inputs whose declaration changed; the reader's own choices persist.
  $effect(() => {
    const declared = {}
    for (const input of report.inputs) declared[input.id] = input.value
    const keep = Object.keys(state).filter(id => Object.hasOwn(declared, id))
    if (keep.length === Object.keys(declared).length) return
    state = { ...declared, ...Object.fromEntries(keep.map(id => [id, state[id]])) }
  })

  /** Every input and derived value, resolved for the current state. */
  const resolved = $derived(resolveValues(state, report.derived))

  /** Apply a new value to one input, clamped to what the control allows. */
  function setInput(id, next) {
    const input = report.inputs.find(candidate => candidate.id === id)
    if (input === undefined) return
    let value = next
    if (!Number.isFinite(value)) return
    if (input.min !== undefined && value < input.min) value = input.min
    if (input.max !== undefined && value > input.max) value = input.max
    if (input.type === 'toggle') value = value === 1 ? 1 : 0
    state = { ...state, [id]: value }
  }

  /** Format one number with an element's own display shape. */
  function format(value, shape = {}) {
    return formatValue(value, { ...shape, locale })
  }

  /** Reset every control to the document's declared starting point. */
  function reset() {
    state = initialState()
  }

  /** Whether the reader has moved anything away from the declared defaults. */
  const changed = $derived(report.inputs.some(input => state[input.id] !== input.value))

  /** The derived values that could not be calculated, in declaration order. */
  const derivedProblems = $derived(
    Object.entries(resolved.problems).filter(([name]) => report.derived.has(name)),
  )
</script>

<section class="vui_report" dir={rtl ? 'rtl' : 'ltr'} aria-labelledby="vui-report-title">
  <header class="vui_head">
    <h3 class="vui_title" id="vui-report-title">{report.title}</h3>
    {#if report.description}
      <p class="vui_description">{report.description}</p>
    {/if}
    {#if streaming}
      <p class="vui_streaming" role="status">読み込み中…</p>
    {:else if changed}
      <button type="button" class="vui_reset" onclick={reset}>初期値に戻す</button>
    {/if}
  </header>

  {#if report.inputs.length}
    <div class="vui_controls">
      {#each report.inputs as input (input.id)}
        <Control {input} value={state[input.id]} onchange={(next) => setInput(input.id, next)} {locale} />
      {/each}
    </div>
  {/if}

  {#if derivedProblems.length > 0}
    <ul class="vui_problems">
      {#each derivedProblems as [name, problem] (name)}
        <li>{name}: {problem}</li>
      {/each}
    </ul>
  {/if}

  <div class="vui_elements">
    {#each report.elements as element, index (index + ':' + element.kind)}
      {#if element.kind === 'kpi'}
        {@const outcome = evaluateAt(element.expression, resolved.values)}
        {@const comparison = element.comparison === undefined ? undefined : evaluateAt(element.comparison, resolved.values)}
        <Kpi kpi={element} {outcome} {comparison}
          format={(value) => format(value, element.shape)}
          formatComparison={(value) => format(value, element.shape)} />
      {:else if element.kind === 'chart'}
        {@const series = element.series.map(entry => entry.values ?? element.categories.map((_, position) => {
          const outcome = evaluateAt(entry.expression, resolved.values, position)
          return outcome.value ?? null
        }))}
        <ChartView chart={element} values={series} {rtl}
          format={(value) => format(value, element.shape)} />
      {:else if element.kind === 'table'}
        {@const cell = (column, row) => evaluateAt(column.expression, resolved.values, row)}
        <DataTable table={element} {cell} {format} />
      {:else if element.kind === 'diagram'}
        <Diagram diagram={element} {rtl} />
      {:else if element.kind === 'code'}
        <CodeSample code={element.code} language={element.language} />
      {:else if element.kind === 'story'}
        <GraphicStory story={element} {locale} />
      {:else if element.kind === 'sequence'}
        <Sequence steps={element.steps} {locale} />
      {:else if element.kind === 'note'}
        <p class="vui_note" data-tone={element.tone}>{element.text}</p>
      {/if}
    {/each}
  </div>

  {#if report.assumptions.length > 0}
    <div class="vui_assumptions">
      <p class="vui_assumptionsTitle">前提</p>
      <ul>
        {#each report.assumptions as assumption (assumption)}
          <li>{assumption}</li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if report.sources?.length}
    <ul class="vui_sources" aria-label={locale.startsWith('ja') ? '出典' : 'Sources'}>
      {#each report.sources as source}
        <li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>
      {/each}
    </ul>
  {/if}

  {#if report.notes}
    <p class="vui_notes">{report.notes}</p>
  {/if}
</section>

<style>
  .vui_sources { margin: 0; padding-inline-start: 1.25rem; color: var(--vui-muted); font-size: .875em; }
  .vui_sources a { color: inherit; }
  @media print { .vui_sources a::after { content: " (" attr(href) ")"; overflow-wrap: anywhere; } }
  .vui_report { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .vui_head { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; }
  .vui_title { margin: 0; color: var(--vui-ink); font-family: Georgia, "Yu Mincho", serif; font-size: clamp(1.18rem, 2.25vw, 1.65rem); font-weight: 650; line-height: 1.45; }
  .vui_description { flex: 1 1 100%; margin: 0; color: var(--vui-muted); font-size: 12px; line-height: 18px; }
  .vui_streaming { margin: 0; color: var(--vui-muted); font-size: 11px; }
  .vui_reset {
    margin-inline-start: auto; padding: 2px 10px; border: 1px solid var(--vui-line); border-radius: 999px;
    background: transparent; color: var(--vui-muted); cursor: pointer; font: inherit; font-size: 11px; min-height: 24px;
  }
  .vui_reset:hover { color: var(--vui-ink); }
  .vui_controls {
    display: grid; gap: 12px 18px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  }
  @media screen and (forced-colors: none) {
    .vui_controls {
      padding: clamp(12px, 3%, 20px);
      border: 1px solid var(--vui-line);
      border-radius: 18px;
      background-color: var(--vui-soft);
      background-image: linear-gradient(115deg, var(--vui-paper), transparent 70%),
        linear-gradient(var(--vui-line) 1px, transparent 1px),
        linear-gradient(90deg, var(--vui-line) 1px, transparent 1px);
      background-size: auto, 24px 24px, 24px 24px;
    }
  }
  .vui_elements { display: flex; flex-direction: column; gap: 18px; }
  .vui_problems, .vui_assumptions ul { margin: 0; padding-inline-start: 1.3em; color: var(--vui-warn); font-size: 12px; line-height: 18px; }
  .vui_note { margin: 0; padding: 10px 12px; border-inline-start: 3px solid var(--vui-line-strong); color: var(--vui-muted); font-size: 12px; line-height: 19px; }
  .vui_note[data-tone='assumption'] { border-color: var(--vui-accent); }
  .vui_note[data-tone='warning'] { border-color: var(--vui-warn); }
  .vui_assumptions { padding-top: 12px; border-top: 1px solid var(--vui-line); }
  .vui_assumptionsTitle { margin: 0 0 4px; color: var(--vui-muted); font-size: 11px; font-weight: 600; }
  .vui_assumptions ul { padding-inline-start: 1.2em; color: var(--vui-muted); }
  .vui_notes { margin: 0; color: var(--vui-muted); font-size: 11px; line-height: 17px; }
  .vui_reset:focus-visible { outline: 2px solid var(--vui-accent); outline-offset: 2px; }
</style>
