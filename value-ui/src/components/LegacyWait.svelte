<script>
  /**
   * The legacy `wsr-wait` block: two sliders and two totals.
   *
   * Self-contained rather than routed through the report engine, because the
   * block predates it and its numbers are fixed by its own declaration. Keeping
   * it separate means the old block cannot drift when the engine changes.
   */
  import { formatValue } from '../lib/format.js'

  let { block, locale = 'ja' } = $props()

  /** The two sliders, with their bounds and units. */
  const SLIDERS = [
    { key: 'checks', max: 500, label: '1日の動作確認回数', unit: '回' },
    { key: 'seconds', max: 60, label: '1回あたりの追加待ち時間', unit: '秒' },
  ]

  /**
   * The reader's own choices, seeded from the block.
   *
   * It is `undefined` until the reader moves a slider, so the block's declared
   * values stay authoritative — which matters when a stream re-renders the same
   * block with a corrected body.
   */
  let moved = $state(undefined)

  /** The current state of both sliders. */
  const state = $derived(moved ?? { checks: block.checks, seconds: block.seconds })

  /** Apply one slider's new value. */
  function setValue(key, next) {
    moved = { ...(moved ?? { checks: block.checks, seconds: block.seconds }), [key]: Number(next) }
  }

  /** Daily and annual totals, derived on every change. */
  const totals = $derived.by(() => {
    const dailySeconds = state.checks * state.seconds
    return {
      daily: dailySeconds / 60,
      annual: dailySeconds * block.days / 3600,
    }
  })
</script>

<div class="vui_wait">
  <p class="vui_waitTitle">コンパイルによる追加待ち時間の試算</p>
  {#each SLIDERS as slider (slider.key)}
    <div class="vui_waitField">
      <div class="vui_waitHead">
        <label for="vui-wait-{slider.key}">{slider.label}</label>
        <output for="vui-wait-{slider.key}">{state[slider.key]}{slider.unit}</output>
      </div>
      <input
        id="vui-wait-{slider.key}"
        type="range"
        min="0"
        max={slider.max}
        value={state[slider.key]}
        oninput={(event) => setValue(slider.key, event.currentTarget.value)}
      />
    </div>
  {/each}
  <div class="vui_totals">
    <div>
      <p class="vui_totalLabel">1日の待ち時間</p>
      <p class="vui_totalValue">{formatValue(totals.daily, { format: 'number', unit: '分', locale })}</p>
    </div>
    <div>
      <p class="vui_totalLabel">年間の待ち時間（{block.days}日稼働）</p>
      <p class="vui_totalValue">{formatValue(totals.annual, { format: 'number', unit: '時間', locale })}</p>
    </div>
  </div>
</div>

<style>
  .vui_wait { padding: 12px 14px; border: 1px solid var(--vui-line); border-radius: 12px; }
  .vui_waitTitle { margin: 0; color: var(--vui-ink); font-size: 13px; font-weight: 600; }
  .vui_waitField { margin-top: 10px; }
  .vui_waitHead { display: flex; justify-content: space-between; color: var(--vui-muted); font-size: 12px; }
  .vui_waitHead output { color: var(--vui-ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .vui_waitField input { width: 100%; margin-top: 4px; min-height: 24px; accent-color: var(--vui-accent); }
  .vui_totals { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--vui-line); }
  .vui_totals > div { flex: 1 1 9em; }
  .vui_totalLabel { margin: 0; color: var(--vui-muted); font-size: 11px; }
  .vui_totalValue { margin: 2px 0 0; color: var(--vui-ink); font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; }
  input:focus-visible { outline: 2px solid var(--vui-accent); outline-offset: 2px; }
</style>
