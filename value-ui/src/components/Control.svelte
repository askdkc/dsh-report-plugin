<script>
  /**
   * One parameter of the report.
   *
   * All four control types write a number, because every control feeds the same
   * expression scope: a slider, a number box, a select whose options carry
   * values, and a switch that resolves to 1 or 0. That is what lets a document
   * swap a slider for a select without touching a single formula.
   */
  import { formatValue } from '../lib/format.js'

  let {
    /** @type {object} the normalised input from the document */
    input,
    /** @type {number} the current value */
    value,
    /** @type {(next: number) => void} applies a new value */
    onchange,
    /** @type {string} the document locale */
    locale = 'ja',
  } = $props()

  /** The current value as the reader sees it. */
  let display = $derived(formatValue(value, { ...input.shape, locale }))

  /** A number box may be typed into and then left: only commit a usable value. */
  function commitNumber(event) {
    const next = Number(event.currentTarget.value)
    if (!Number.isFinite(next)) {
      event.currentTarget.value = String(value)
      return
    }
    onchange(next)
  }
</script>

<div class="vui_field">
  <div class="vui_fieldHead">
    <label class="vui_fieldLabel" for="vui-{input.id}">{input.label}</label>
    <output class="vui_fieldValue" for="vui-{input.id}">{display}</output>
  </div>

  {#if input.type === 'range'}
    <!--
      The value is set explicitly and read back on input. A two-way binding
      writes the browser's own default (50 for a bare range) into the document
      state on mount, before min and max exist, so the declared starting value
      would be replaced by a number the document never asked for.
    -->
    <input
      id="vui-{input.id}"
      class="vui_slider"
      type="range"
      min={input.min}
      max={input.max}
      step={input.step}
      {value}
      oninput={(event) => onchange(Number(event.currentTarget.value))}
      aria-describedby={input.description ? `vui-${input.id}-note` : undefined}
    />
  {:else if input.type === 'number'}
    <input
      id="vui-{input.id}"
      class="vui_number"
      type="number"
      min={input.min}
      max={input.max}
      step={input.step}
      value={value}
      onchange={commitNumber}
      aria-describedby={input.description ? `vui-${input.id}-note` : undefined}
    />
  {:else if input.type === 'select'}
    <select
      id="vui-{input.id}"
      class="vui_select"
      value={value}
      onchange={(event) => onchange(Number(event.currentTarget.value))}
      aria-describedby={input.description ? `vui-${input.id}-note` : undefined}
    >
      {#each input.options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
  {:else}
    <label class="vui_switch">
      <input
        id="vui-{input.id}"
        type="checkbox"
        checked={value === 1}
        onchange={(event) => onchange(event.currentTarget.checked ? 1 : 0)}
        aria-describedby={input.description ? `vui-${input.id}-note` : undefined}
      />
      <span>{value === 1 ? 'オン' : 'オフ'}</span>
    </label>
  {/if}

  {#if input.description}
    <p class="vui_fieldNote" id="vui-{input.id}-note">{input.description}</p>
  {/if}
</div>

<style>
  .vui_field { min-width: 0; }
  .vui_fieldHead { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }
  .vui_fieldLabel { color: var(--vui-muted); font-size: 12px; line-height: 18px; }
  .vui_fieldValue { color: var(--vui-ink); font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .vui_slider { width: 100%; margin: 4px 0 0; min-height: 24px; accent-color: var(--vui-accent); }
  .vui_number, .vui_select {
    box-sizing: border-box; width: 100%; min-height: 32px; margin-top: 4px; padding: 4px 8px;
    border: 1px solid var(--vui-line); border-radius: 8px; background: var(--vui-paper); color: var(--vui-ink);
    font: inherit; font-size: 13px; font-variant-numeric: tabular-nums;
  }
  .vui_switch { display: inline-flex; gap: 8px; align-items: center; margin-top: 6px; color: var(--vui-ink); font-size: 13px; }
  .vui_switch input { width: 18px; height: 18px; accent-color: var(--vui-accent); }
  .vui_fieldNote { margin: 4px 0 0; color: var(--vui-muted); font-size: 11px; line-height: 16px; }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--vui-accent); outline-offset: 2px; }
</style>
